// Public rating API.
//
//   predict(game, cal)        -> predicted rating before the game (outlined badge)
//   rate(detail, cal, opts)   -> live or final rating from a GameDetail (filled badge)
//   predictF1 / rateF1        -> the F1 race (other F1 sessions are not rated)
//
// A Rating is: { state: 'predicted'|'live'|'final', value: 0..100, band: {key,label},
//   reasons: [{text, tone}], explain: string, components?, curve?, wp?, source? }

import RATING from '../../config/rating.js';
import { LEAGUE_BY_KEY } from '../core/leagues.js';
import { buildTimeline } from './timeline.js';
import { swing, closeness, leadChanges, comeback, novelty, pace, homeResult, lastLeadChangeT, lastGoAhead, lastBelowT } from './components.js';
import { contextFactors, priorRaw, stakesComponent } from './prior.js';
import { weighted, rawToRating, normalizeF1, rerank } from './calibrate.js';
import { componentsFrom, normalize, composite, weightsFor, bonusFrom, applyStakes } from './score.js';
import { inGameReasons, pickReasons, joinReasons } from './explain.js';
import { measureF1, f1Reasons, f1Bonus, f1StakesTier } from './f1.js';
import { predictGame, liveBlend } from '../predict/index.js';
import { currentModel } from './model.js';
import { rateTeamV2, MODEL_VERSION } from './v2/index.js';
import { rateF1V2 } from './v2/f1.js';

export { getCalibration, setCalibration, prepareCalibration } from './calibrate.js';
export { componentsFrom } from './score.js';

export const ENGINE_VERSION = RATING.version;
export { currentModel, setModel, MODELS } from './model.js';

/** Load what the active model needs before rating a league (v2: suspense table, MLB WE table). */
export async function prepareModel(league, model = currentModel()) {
  if (model !== 'v2') return;
  const { loadSuspense } = await import('./v2/suspense.js');
  const jobs = [loadSuspense()];
  if (LEAGUE_BY_KEY[league]?.sport === 'baseball') jobs.push(import('./v2/mlbwe.js').then((m) => m.loadWinExpectancy()));
  await Promise.all(jobs);
}

/** Version tag of the active model, used to key cached final ratings. */
export function engineVersion(model = currentModel()) {
  return model === 'v2' ? MODEL_VERSION : String(RATING.version);
}

/** Components shown as bars on the explanation sheet. */
const SHOWN = ['finish', 'maxSwing', 'comeback', 'swing', 'closeness', 'leadChanges', 'quality', 'pace'];

export function bandOf(value) {
  const v = Math.round(value);
  return RATING.bands.find((b) => v >= b.min) || RATING.bands[RATING.bands.length - 1];
}

function finish(state, value, reasons, extra = {}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const picked = pickReasons(reasons, v);
  return {
    state,
    value: v,
    band: bandOf(v),
    reasons: picked.map(({ text, tone }) => ({ text, tone })),
    explain: joinReasons(picked),
    engine: extra.engine ?? engineVersion(),
    ...extra,
  };
}

/**
 * Predicted (pre-game) rating, from the pre-game model in js/predict (league base rate + terms,
 * range, P(Great)). `ctx` carries Elo / importance / injuries from data/predictions.json.
 */
export function predict(game, cal, ctx = {}) {
  if (game.sport === 'racing' && !game.isRace) return null;
  const p = predictGame(game, ctx);
  if (!p) return null;
  const value = p.value ?? Math.round(p.exact);
  return {
    state: 'predicted',
    value,
    band: bandOf(value),
    reasons: p.reasons.map(({ text, tone }) => ({ text, tone })),
    explain: p.explain,
    engine: ENGINE_VERSION,
    pred: p,
  };
}

const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : x);

/** Measure everything for a game detail (used by rate() and the backfill). */
export function measure(detail, opts = {}) {
  const tl = opts.timeline || buildTimeline(detail, opts.timelineOpts);
  const game = detail.game;
  const lg = LEAGUE_BY_KEY[game.league];
  const live = game.state === 'in';
  const result = tl.final ? homeResult(game, tl.scores) : null;
  const late = RATING.lateWindow;
  const end = Math.max(tl.progress, 0);
  const start = tl.final ? Math.min(1 - late, end) : Math.max(0, end - late);
  const ctx = contextFactors(game, { pregameProb: tl.preProb });
  const scoresNow = tl.scores.filter((s) => s.t <= end + 1e-9);
  const lastScore = scoresNow.at(-1) || { hs: 0, as: 0 };
  const k = RATING.lateK[lg.sport] ?? 2.5;
  const m = {
    timeline: tl,
    swing: swing(tl.points, end, k),
    closeness: closeness(tl.points, tl.scores, start, end, lg.oneScore ?? 1),
    leadChanges: leadChanges(tl.scores, end, live),
    comeback: comeback(tl.points, tl.scores, end, tl.final, result),
    novelty: novelty(tl, detail, result),
    pace: pace(tl, detail),
    context: ctx,
    stakes: stakesComponent(ctx),
    marginNow: lastScore.hs - lastScore.as,
    scores: scoresNow.length,
  };
  const ex = m.novelty.extra;
  // Finish: when the last lead change or tie came. A shootout decides the game at the very end.
  let tau = lastLeadChangeT(tl.scores, end);
  if (ex.pens || ex.shootout) tau = Math.max(tau, 1.01);
  const flags = m.novelty.flags.map((f) => f.key);
  let ff = flags.includes('walkOff') || (flags.includes('lateWinner') && lg.sport !== 'soccer');
  if (lg.sport === 'soccer' && tl.final && result !== 0.5) {
    const g = lastGoAhead(tl.scores, result);
    if (g && /^9\d'?\s*\+/.test(g.clock || '')) ff = true; // stoppage-time winner
  }
  m.finish = { tau, flag: ff };
  // Winner (or current leader) as underdog: their pre-game win probability.
  const leader = tl.final ? (result === 1 ? 'home' : result === 0 ? 'away' : null) : (m.marginNow > 0 ? 'home' : m.marginNow < 0 ? 'away' : null);
  const pp = leader && tl.preProb != null ? (leader === 'home' ? tl.preProb : 1 - tl.preProb) : null;
  // When the winner last had real doubt (win probability below each lock level).
  const fw = lastBelowT(tl.points, end, leader).map(r4);
  m.base = {
    swb: m.swing.bins.map(r4), mxb: m.swing.mxb.map(r4), el: r4(m.swing.elapsed), su: r4(m.swing.su),
    cl: r4(m.closeness.raw), mw: r4(m.comeback.minWp), mt: tl.final ? r4(m.comeback.t) : 1,
    ft: r4(tau), fw, ff: ff ? 1 : 0, ll: m.leadChanges.lateScore,
    ot: ex.ot || 0, so: ex.shootout ? 1 : 0, pn: ex.pens ? 1 : 0, inn: ex.innings || 0, sd: ex.sdRounds || 0, po: ex.playoff ? 1 : 0,
    np: r4(m.novelty.points), pc: r4(m.pace.raw), q: r4(ctx.quality), st: ctx.stakes, riv: ctx.rivalry, rk: ctx.ranked,
    sm: ctx.stakesTier ?? 1, pp: pp == null ? null : r4(pp),
    os: Math.abs(m.marginNow) <= (lg.oneScore ?? 1) ? 1 : 0,
  };
  m.raw = componentsFrom(m.base, game.league);
  m.priorRaw = priorRaw(ctx, game);
  return m;
}

/**
 * Engine v5 rating from base measurements and a league calibration:
 * composite -> 52 + 17.5 z(percentile) -> + bonuses -> stakes above 50 -> 0..100.
 */
export function ratingFromBase(b, cal, league) {
  const comps = componentsFrom(b, league);
  const norm = normalize(comps, cal?.scales || RATING.leagues[league]?.scales);
  const raw = composite(norm, weightsFor(league));
  const base = rawToRating(raw, cal);
  const bonus = bonusFrom(b, league);
  const value = Math.max(0, Math.min(100, applyStakes(rerank(base + bonus.total, cal), b.sm ?? 1)));
  return { value, raw, base, bonus, norm };
}

/**
 * "Excitement intensity" curve for the game page: windowed win-probability swing plus
 * closeness, 0..100 at ~120 points across the game.
 */
export function excitementCurve(tl, scale) {
  const pts = tl.points;
  if (pts.length < 2) return [];
  const end = Math.max(tl.progress, 0.01);
  const n = 120;
  const win = 0.04;
  const out = [];
  let j = 0;
  for (let i = 0; i <= n; i++) {
    const t = (end * i) / n;
    while (j < pts.length - 1 && pts[j + 1].t <= t) j++;
    let s = 0;
    for (let k = j; k > 0 && pts[k].t > t - win; k--) s += Math.abs(pts[k].wp - pts[k - 1].wp);
    const rate = s / (win * (scale || 3));
    const wp = pts[j].wp;
    const close = 1 - Math.abs(wp - 0.5) * 2;
    const lateness = 0.55 + 0.45 * Math.min(1, t);
    out.push({ t, v: Math.min(1, 0.62 * Math.min(1, rate) + 0.38 * close * lateness) * 100 });
  }
  // Light smoothing.
  return out.map((p, i) => {
    const a = out[Math.max(0, i - 1)].v;
    const b = out[Math.min(out.length - 1, i + 1)].v;
    return { t: p.t, v: Math.round((a + 2 * p.v + b) / 4) };
  });
}

/** Downsample the win-probability series for charts. */
function wpSeries(tl, max = 240) {
  const pts = tl.points;
  if (pts.length <= max) return pts.map((p) => ({ t: +p.t.toFixed(4), wp: +p.wp.toFixed(3) }));
  const step = pts.length / max;
  const out = [];
  for (let i = 0; i < max; i++) {
    const p = pts[Math.floor(i * step)];
    out.push({ t: +p.t.toFixed(4), wp: +p.wp.toFixed(3) });
  }
  const last = pts[pts.length - 1];
  out.push({ t: +last.t.toFixed(4), wp: +last.wp.toFixed(3) });
  return out;
}

/**
 * Live or final rating from a GameDetail.
 * @param {object} detail
 * @param {object} cal calibration for the league (getCalibration)
 * @param {{predicted?: object}} [opts] predicted rating, used to blend while live
 */
export function rate(detail, cal, opts = {}) {
  const game = detail.game;
  const model = opts.model || cal?.model || currentModel();
  if (game.sport === 'racing') return model === 'v2' ? rateF1V2(detail, cal, { ...opts, predict, finish, f1RatingFromRaw }) : rateF1(detail, cal, opts);
  if (game.state === 'pre' || game.canceled) return predict(game, cal);
  if (model === 'v2') return rateV2(detail, cal, opts);
  const m = measure(detail);
  const r = ratingFromBase(m.base, cal, game.league);
  const inGame = r.value;
  const live = game.state === 'in';
  const lg = LEAGUE_BY_KEY[game.league];
  const reasons = inGameReasons(m, r.norm, weightsFor(game.league), {
    league: game.league, sport: lg.sport, final: m.timeline.final, live, context: m.context, game, bonus: r.bonus,
  });
  let value = inGame;
  let predicted = opts.predicted;
  if (live) {
    if (!predicted) predicted = predict(game, cal);
    // Live = w * Predicted + (1 - w) * Measured so far, w = (1 - progress)^2.
    value = liveBlend(predicted?.value ?? 50, inGame, m.timeline.progress);
    const a = 1 - (1 - Math.min(1, Math.max(0, m.timeline.progress))) ** 2;
    if (a < 0.5) {
      for (const x of predicted?.reasons || []) if (x.tone === '+') reasons.push({ ...x, score: 0.05 });
    }
  }
  return finish(live ? 'live' : 'final', value, reasons, {
    components: Object.fromEntries(SHOWN.filter((k) => r.norm[k] != null).map((k) => [k, +r.norm[k].toFixed(3)])),
    raw: +r.raw.toFixed(4),
    inGame: Math.round(inGame),
    bonus: { ot: Math.round(r.bonus.ot), upset: Math.round(r.bonus.upset), novelty: Math.round(r.bonus.novelty) },
    stakes: m.base.sm,
    source: m.timeline.source,
    progress: +m.timeline.progress.toFixed(3),
    curve: excitementCurve(m.timeline, cal?.scales?.swing),
    wp: wpSeries(m.timeline),
    scores: m.timeline.scores.map((s) => ({ t: +s.t.toFixed(4), hs: s.hs, as: s.as, side: s.side })),
  });
}

/** Excitement model v2 (see rating/v2/index.js). */
function rateV2(detail, cal, opts) {
  const game = detail.game;
  const live = game.state === 'in';
  const predicted = live ? (opts.predicted || predict(game, cal)) : null;
  const r = rateTeamV2(detail, cal, { measure, predicted, end: opts.end, replay: opts.replay });
  const tl = r.m.timeline;
  if (live && Math.min(1, tl.progress) < 0.5) {
    for (const x of predicted?.reasons || []) if (x.tone === '+') r.reasons.push({ ...x, score: 0.05 });
  }
  return finish(r.state, r.value, r.reasons, {
    ...r.extra,
    model: 'v2',
    engine: MODEL_VERSION,
    source: tl.source,
    progress: +tl.progress.toFixed(3),
    curve: excitementCurve(tl, cal?.scales?.swing),
    wp: wpSeries(tl),
    scores: tl.scores.map((s) => ({ t: +s.t.toFixed(4), hs: s.hs, as: s.as, side: s.side })),
  });
}

// ---------- F1 ----------

export function predictF1(game, cal, standings, ctx = {}) {
  return predict(game, cal, ctx);
}

/** F1 rating from raw race measurements (shared with the backtest). */
export function f1RatingFromRaw(rawM, cal, stakes, R = RATING) {
  const norm = normalizeF1(rawM, cal?.scales || RATING.f1.scales);
  const raw = weighted(norm, RATING.f1.weights);
  const bonus = f1Bonus(rawM, R);
  const value = Math.max(0, Math.min(100, applyStakes(rerank(rawToRating(raw, cal, R) + bonus.total, cal, R), f1StakesTier(stakes))));
  return { value, norm, raw, bonus };
}

export function rateF1(detail, cal, opts = {}) {
  const game = detail.game;
  if (!game.isRace) return null;
  const hasData = detail.f1?.laps?.length > 0;
  if (game.state === 'pre' || !hasData) {
    const pred = opts.predicted || predictF1(game, cal, detail.f1?.standings);
    // During the race without lap data we can only show the prediction.
    return pred ? { ...pred, state: game.state === 'post' ? 'predicted' : pred.state, pending: game.state !== 'pre' } : null;
  }
  const m = measureF1(detail);
  const { value, norm, raw } = f1RatingFromRaw(m.raw, cal, m.facts.stakes);
  return finish(game.state === 'in' ? 'live' : 'final', value, f1Reasons(m, norm), {
    components: Object.fromEntries(Object.entries(norm).map(([k, v]) => [k, +v.toFixed(3)])),
    raw: +raw.toFixed(4),
    facts: m.facts,
  });
}
