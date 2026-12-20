// Turns a GameDetail into the series the rating engine measures:
//   points: [{t, wp, hs, as}]  home win probability over game time t (0..1 regulation, >1 overtime)
//   scores: [{t, hs, as, side}] every score change, starting at 0-0
// ESPN's per-play win probability is used when present; otherwise a fallback model from wp.js
// is evaluated on a fine time grid plus every score change.

import RATING from '../../config/rating.js';
import { LEAGUE_BY_KEY } from '../core/leagues.js';
import { clockT, baseballT } from '../core/gametime.js';
import { marginWp, driftFromProb, splitRates, soccerWp, hockeyWpLambda, runsWp } from './wp.js';

/** Score changes, starting with 0-0 at t = 0. */
export function scoreSeries(detail) {
  const out = [{ t: 0, hs: 0, as: 0, side: null }];
  if (detail.sport === 'soccer') {
    for (const g of detail.soccer?.goals || []) {
      out.push({ t: g.t, hs: g.hs, as: g.as, side: g.side, who: g.athlete, type: g.type, clock: g.clock });
    }
    return out;
  }
  let hs = 0;
  let as = 0;
  for (const p of detail.plays || []) {
    if (p.hs == null || p.as == null) continue;
    if (p.shootout) continue; // shootout attempts are not goals
    if (p.hs !== hs || p.as !== as) {
      const side = p.hs > hs ? 'home' : p.as > as ? 'away' : null;
      hs = p.hs;
      as = p.as;
      out.push({ t: p.t, hs, as, side, who: p.athlete, period: p.period, clock: p.clock, half: p.half });
    }
  }
  return out;
}

/** Current game time t for a live game, from its status line. */
export function progressFromStatus(game) {
  const lg = LEAGUE_BY_KEY[game.league];
  if (!lg || game.state === 'pre') return 0;
  if (game.state === 'post') return 1;
  switch (lg.sport) {
    case 'soccer': {
      const m = String(game.clock || game.detail || '').match(/(\d+)/);
      if (/half/i.test(game.detail || '') && !m) return 0.5;
      const min = m ? +m[1] : 0;
      return min <= 90 ? min / 90 : 1 + (min - 90) / 90;
    }
    case 'baseball': {
      const d = String(game.detail || '');
      const half = /^(bot|bottom|end)/i.test(d) ? 'bottom' : 'top';
      const outs = /^(mid|end)/i.test(d) ? 3 : game.live?.baseball?.outs ?? 0;
      return baseballT(game.period || 1, half, outs);
    }
    case 'racing':
      return 0;
    default:
      if (/half/i.test(game.detail || '') && lg.periods === 4) return 0.5;
      return clockT(lg, game.period || 1, game.clock, { clockMode: 'remaining' });
  }
}

function lastOf(arr) {
  return arr[arr.length - 1];
}

/** Final result for the home team: 1 win, 0 loss, 0.5 draw/unknown. */
function homeResult(game, scores) {
  if (game.home?.winner) return 1;
  if (game.away?.winner) return 0;
  const last = lastOf(scores);
  const hs = game.home?.score ?? last.hs;
  const as = game.away?.score ?? last.as;
  if (hs > as) return 1;
  if (as > hs) return 0;
  return 0.5;
}

function scoreAt(scores, t) {
  let s = scores[0];
  for (const x of scores) {
    if (x.t <= t + 1e-9) s = x; else break;
  }
  return s;
}

/** Pre-game home win probability: odds, ESPN predictor, or ESPN's first win-probability point. */
export function pregameHomeProb(detail) {
  const o = detail.odds || detail.game?.odds;
  if (o?.home != null && o?.away != null) {
    // Two-way equivalent for margin models (split the draw).
    return o.draw != null ? o.home + o.draw / 2 : o.home;
  }
  if (detail.predictor?.home) return detail.predictor.home;
  if (detail.wp?.length) return detail.wp[0].wp;
  return null;
}

function maxT(detail, scores, game) {
  let t = 0;
  for (const p of detail.plays || []) if (p.t > t && !p.shootout) t = p.t;
  for (const s of scores) if (s.t > t) t = s.t;
  if (detail.wp?.length) t = Math.max(t, lastOf(detail.wp).t);
  return t;
}

function espnPoints(detail, scores, progress, final, game) {
  const pts = detail.wp.map((w) => ({ t: w.t, wp: w.wp }));
  if (pts[0].t > 0.001) pts.unshift({ t: 0, wp: pts[0].wp });
  if (final) {
    const r = homeResult(game, scores);
    const last = lastOf(pts);
    if (Math.abs(last.wp - r) > 0.001) pts.push({ t: Math.max(progress, last.t), wp: r });
  }
  return pts;
}

/** Regulation time remaining (in regulation units) for the overtime-aware margin/poisson models. */
function remaining(t, lg, game) {
  if (t < 1) return 1 - t;
  // Overtime: time left in the current OT period, in units of regulation.
  const playoffHockey = lg.sport === 'hockey' && game.seasonType === 3;
  const otMin = lg.sport === 'soccer' ? 30 : playoffHockey ? 20 : lg.otMinutes || 5;
  const regMin = lg.periods * lg.periodMinutes;
  const ot = otMin / regMin;
  const k = Math.floor((t - 1) / ot + 1e-9);
  return Math.max(0, 1 + (k + 1) * ot - t);
}

function modelPoints(detail, scores, progress, final, game, preProb) {
  const lg = LEAGUE_BY_KEY[game.league];
  const p = RATING.leagues[game.league] || {};
  const sport = lg.sport;
  const odds = detail.odds || game.odds;
  let wpAt;
  const extraTimes = [];
  let penMisses = [];
  if (sport === 'soccer') {
    const base = splitRates(p.goalsPerGame || 2.8, odds?.home, odds?.away);
    const ke = detail.soccer?.keyEvents || [];
    // A red card cuts the short-handed side's scoring rate (x0.7) for the rest of the game.
    const reds = ke.filter((k) => /red/i.test(k.type) && !k.shootout && k.t != null && k.side);
    const W = RATING.sports.soccer;
    for (const r of reds) extraTimes.push(r.t);
    const ratesAt = (t) => {
      let h = 1;
      let a = 1;
      for (const r of reds) if (r.t <= t + 1e-9) { if (r.side === 'home') h *= W.redCardRate; else a *= W.redCardRate; }
      return { home: base.home * h, away: base.away * a };
    };
    wpAt = (t, s) => soccerWp(s.hs - s.as, t < 1 ? 1 - t : remaining(t, lg, game), ratesAt(t), 0.5);
    // Missed or saved penalties (not in a shootout) are win-probability swings of their own.
    penMisses = ke.filter((k) => !k.shootout && k.t != null && k.side && (/penalty-*(saved|missed)/i.test(k.type) || /penalty (missed|saved)|missed (a )?penalty|penalty .*(saved|wide|over the bar|hits the (post|bar))/i.test(k.text)));
  } else if (sport === 'hockey') {
    const pr = preProb ?? 0.53;
    const rates = splitRates((p.goalsPerTeam || 3.1) * 2, pr, 1 - pr);
    const otHome = RATING.sports.hockey.otHomeEdge;
    const H = RATING.sports.hockey;
    // Power plays: the side with the extra skater scores at ppRate x its rate while it lasts.
    const windows = [];
    for (const pl of detail.plays || []) {
      if (!/penalty/i.test(pl.type || '') || !pl.side || /misconduct|shot/i.test(pl.text || '') || pl.t == null || pl.t >= 1) continue;
      const mins = /major|5 minutes/i.test(pl.text || '') ? 5 : /4 minutes|double minor/i.test(pl.text || '') ? 4 : 2;
      windows.push({ side: pl.side === 'home' ? 'away' : 'home', t0: pl.t, t1: pl.t + mins / 60 });
      extraTimes.push(pl.t);
    }
    const goals = scores.slice(1);
    for (const w of windows) {
      // A minor ends when the power-play side scores.
      const g = goals.find((x) => x.side === w.side && x.t > w.t0 && x.t < w.t1);
      if (g && w.t1 - w.t0 <= 4 / 60 + 1e-9) w.t1 = g.t;
    }
    wpAt = (t, s) => {
      const d = s.hs - s.as;
      if (t >= 1) {
        // Overtime is sudden death; tied => roughly a coin flip with a small home edge.
        return d > 0 ? 1 : d < 0 ? 0 : otHome;
      }
      const f = 1 - t;
      let lh = rates.home * f;
      let la = rates.away * f;
      for (const w of windows) {
        if (t < w.t0 - 1e-9 || t >= w.t1) continue;
        const left = Math.min(w.t1, 1) - t;
        if (w.side === 'home') lh += rates.home * (H.ppRate - 1) * left; else la += rates.away * (H.ppRate - 1) * left;
      }
      // Pulled goalie: in the final minutes a side down by one or two scores (and concedes) more.
      const en = H.emptyNetMinutes / 60;
      if (f < en && d !== 0 && Math.abs(d) <= 2) {
        const trailHome = d < 0;
        if (trailHome) { lh += rates.home * H.emptyNetTrail * f; la += rates.away * H.emptyNetLead * f; }
        else { la += rates.away * H.emptyNetTrail * f; lh += rates.home * H.emptyNetLead * f; }
      }
      return hockeyWpLambda(d, lh, la, otHome);
    };
  } else if (sport === 'baseball') {
    const drift = driftFromProb(preProb ?? 0.54, 4.4);
    wpAt = (t, s) => {
      const fr = t < 1 ? 1 - t : Math.max(1 / 54, (1 + Math.ceil((t - 1) * 9 + 1e-9) / 9) - t);
      return runsWp(s.hs - s.as, fr, 4.4, drift);
    };
  } else {
    const sigma = p.sigma || 12;
    const drift = driftFromProb(preProb ?? 0.55, sigma);
    wpAt = (t, s) => marginWp(s.hs - s.as, remaining(t, lg, game), sigma, drift);
  }

  const end = Math.max(progress, 0);
  const step = 1 / 180;
  const times = new Set();
  for (let t = 0; t <= end + 1e-9; t += step) times.add(+t.toFixed(5));
  for (const s of scores) if (s.t <= end + 1e-9) times.add(+s.t.toFixed(5));
  for (const x of extraTimes) if (x <= end + 1e-9) times.add(+x.toFixed(5));
  times.add(+end.toFixed(5));
  const sorted = [...times].sort((a, b) => a - b);
  const pts = sorted.map((t) => {
    const s = scoreAt(scores, t);
    return { t, wp: wpAt(t, s) };
  });
  // A missed penalty: just before the kick the win probability already counted on a likely goal.
  if (penMisses.length) {
    const conv = RATING.sports.soccer.penaltyConversion;
    for (const k of penMisses) {
      if (k.t > end + 1e-9) continue;
      const s = scoreAt(scores, k.t);
      const scored = { ...s, hs: s.hs + (k.side === 'home' ? 1 : 0), as: s.as + (k.side === 'away' ? 1 : 0) };
      const missed = wpAt(k.t, s);
      const tb = Math.max(0, k.t - 1e-4);
      pts.push({ t: tb, wp: conv * wpAt(k.t, scored) + (1 - conv) * missed }, { t: k.t + 1e-5, wp: missed });
    }
    pts.sort((a, b) => a.t - b.t);
  }
  if (final) {
    const r = homeResult(game, scores);
    pts.push({ t: end, wp: r });
  }
  return pts;
}

/**
 * @param {object} detail GameDetail from an adapter
 * @returns {{points: {t:number, wp:number, hs:number, as:number}[], scores: object[], progress: number,
 *   final: boolean, source: 'espn'|'model', league: string, sport: string, preProb: number|null}}
 */
export function buildTimeline(detail, opts = {}) {
  const game = detail.game;
  const lg = LEAGUE_BY_KEY[game.league];
  const final = game.state === 'post' && !game.canceled;
  const scores = scoreSeries(detail);
  const lastT = maxT(detail, scores, game);
  let progress;
  if (final) progress = Math.max(1, lastT);
  else if (game.state === 'in') progress = detail.progressOverride ?? Math.max(lastT, Math.min(progressFromStatus(game), lastT + 0.05));
  else progress = 0;

  const preProb = pregameHomeProb(detail);
  // A model can supply its own win-probability source (v2: the MLB win-expectancy table).
  const alt = opts.points ? opts.points(detail, { scores, progress, final, game, preProb, result: final ? homeResult(game, scores) : null }) : null;
  const useEspn = !alt && detail.wp && detail.wp.length >= 10;
  const raw = alt || (useEspn
    ? espnPoints(detail, scores, progress, final, game)
    : modelPoints(detail, scores, progress, final, game, preProb));
  const points = raw.map((pt) => {
    const s = scoreAt(scores, pt.t);
    return { t: pt.t, wp: pt.wp, hs: s.hs, as: s.as };
  });
  return {
    points,
    scores,
    progress,
    final,
    source: alt ? (opts.source || 'alt') : useEspn ? 'espn' : 'model',
    league: lg.key,
    sport: lg.sport,
    preProb: preProb ?? (points[0]?.wp ?? null),
  };
}
