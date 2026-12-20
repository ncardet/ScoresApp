// Live situation per sport (excitement model v2): the inputs to suspense S and pressure P, the
// garbage-time guard and the "watch now" reason line. Each sport has its own adapter; any field
// a feed doesn't provide falls back to "no signal" (0 pressure, no boost) rather than failing.
//
//   situation(detail, tl, { end, replay }) -> {
//     t, extraTime, wp, three?, boost, add, garbage, pressure (0..100), facts[], reason, li? }
//
// `end` is the moment being rated (tl.progress live). `replay` = true when replaying an old game
// minute by minute: the scoreboard's live situation (game.live) then isn't used.

import { LEAGUE_BY_KEY } from '../../core/leagues.js';
import RATING from '../../../config/rating.js';
import { XCFG as X } from './profile.js';
import { poissonOutcome, splitRates } from '../wp.js';
import { winExpectancyTable, leverageIndex, basesMask } from './mlbwe.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function scoreAt(scores, t) {
  let s = scores[0] || { hs: 0, as: 0 };
  for (const x of scores) { if (x.t <= t + 1e-9) s = x; else break; }
  return s;
}

function wpAt(points, t) {
  let w = points[0]?.wp ?? 0.5;
  for (const p of points) { if (p.t <= t + 1e-9) w = p.wp; else break; }
  return w;
}

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

function mmss(minutes) {
  const s = Math.max(0, Math.round(minutes * 60));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Regulation minutes, and minutes left in the current period / regulation at time t. */
function clockInfo(lg, t) {
  const reg = (lg.periods || 4) * (lg.periodMinutes || 12);
  if (t >= 1) {
    const ot = lg.otMinutes || 5;
    const into = ((t - 1) * reg) % ot;
    return { reg, leftReg: 0, leftPeriod: Math.max(0, ot - into), period: lg.periods + 1 + Math.floor(((t - 1) * reg) / ot), ot: true };
  }
  const el = t * reg;
  const period = Math.min(lg.periods, Math.floor(el / lg.periodMinutes) + 1);
  return { reg, leftReg: reg - el, leftPeriod: period * lg.periodMinutes - el, period, ot: false };
}

const abbr = (game, side) => (side === 'home' ? game.home : game.away)?.abbr || (side === 'home' ? 'Home' : 'Away');
const NON_SCRIMMAGE = /timeout|kickoff|end of|end period|end quarter|end half|end game|two-minute|coin toss/i;
const playsUpTo = (detail, end) => (detail.plays || []).filter((p) => p.t != null && p.t <= end + 1e-9);

// ---------- shared ----------

function garbageLead(lg, margin, t, inning) {
  const G = X.garbage.lead;
  const lead = Math.abs(margin);
  if (lg.sport === 'baseball') return inning > X.garbage.baseballAfterInning && lead >= G.baseball;
  const need = G[lg.key] ?? G[lg.sport];
  return need != null && lead >= need;
}

function soccerThreeWay(detail, tl, end, s) {
  const game = detail.game;
  const odds = detail.odds || game.odds;
  const p = RATING.leagues[game.league] || {};
  const base = splitRates(p.goalsPerGame || X.soccer.goalsPerGame, odds?.home, odds?.away);
  let h = 1;
  let a = 1;
  for (const k of detail.soccer?.keyEvents || []) {
    if (/red/i.test(k.type || '') && !k.shootout && k.t != null && k.t <= end + 1e-9) {
      if (k.side === 'home') h *= X.soccer.redCardRate; else if (k.side === 'away') a *= X.soccer.redCardRate;
    }
  }
  // Time left: regulation (stoppage counts as nearly over), then extra time (30 minutes).
  const left = end < 1 ? 1 - end : end < 1.34 && (game.period || 0) >= 3 ? Math.max(0.01, 4 / 3 - end) : 0.02;
  const o = poissonOutcome(s.hs - s.as, base.home * h * left, base.away * a * left);
  return { home: o.win, draw: o.draw, away: o.loss };
}

/** Knockout soccer (single game or a second leg): a draw isn't a result, so two-way. */
function soccerKnockout(game) {
  const notes = (game.notes || []).join(' ');
  return /2nd leg|second leg|final|semifinal|quarterfinal|round of|knockout|play-?off/i.test(notes) && !/1st leg|first leg|group|league phase/i.test(notes);
}

// ---------- per sport ----------

function football(detail, tl, end, replay) {
  const game = detail.game;
  const lg = LEAGUE_BY_KEY[game.league];
  const P = X.pressure.football;
  const s = scoreAt(tl.scores, end);
  const margin = s.hs - s.as;
  const ci = clockInfo(lg, end);
  // Timeouts, kickoffs and period ends carry no field position (ESPN gives them 0 yards to go),
  // so only scrimmage plays count for field position, red-zone trips and 4th downs.
  const plays = playsUpTo(detail, end).filter((p) => !NON_SCRIMMAGE.test(p.type || '') && (p.yte == null || (p.yte > 0 && p.yte < 100)));
  const last = plays.at(-1);
  const live = !replay ? game.live : null;
  const poss = live?.possession || last?.side || null;
  let yte = last?.yte ?? null;
  if (live?.yardLine != null && live?.possessionText && poss) {
    // "BUF 35": inside the possessing team's own half when its own abbreviation is shown.
    const own = live.possessionText.startsWith(abbr(game, poss));
    yte = own ? 100 - live.yardLine : live.yardLine;
  }
  const redZone = live?.redZone || (yte != null && yte <= 20);
  let pressure = 0;
  const facts = [];
  if (yte != null && yte < 50) { pressure += P.opponentTerritory; facts.push(`${abbr(game, poss)} in opponent territory`); }
  if (redZone) { pressure += P.redZone; facts.push('Red zone'); }
  const w0 = end - P.window;
  const recent = plays.filter((p) => p.t > w0);
  let rzTrips = 0;
  let prevRz = false;
  for (const p of recent) { const rz = p.yte != null && p.yte <= 20; if (rz && !prevRz) rzTrips++; prevRz = rz; }
  const fourth = recent.filter((p) => p.down === 4 && !/punt|field goal|kneel/i.test(`${p.type} ${p.text}`)).length;
  const turnovers = recent.filter((p) => /interception|fumble recovery \(opponent\)|fumble lost/i.test(`${p.type} ${p.text}`)).length;
  pressure += P.redZoneTrips * rzTrips + P.fourthDown * fourth + P.turnover * turnovers;
  if (turnovers) facts.push(`${plural(turnovers, 'turnover')} in the last 10 minutes`);
  if (fourth) facts.push(`${plural(fourth, '4th-down try', )} in the last 10 minutes`);
  // Boost: one-score game in the 4th, trailing team has the ball, 4:00 or less left.
  const oneScore = Math.abs(margin) <= lg.oneScore && margin !== 0;
  const trailing = margin > 0 ? 'away' : margin < 0 ? 'home' : null;
  const boostOn = oneScore && end >= 0.75 && (ci.ot || ci.leftReg <= X.suspense.nflBoostMinutes) && poss && poss === trailing;
  let reason = '';
  const left = ci.ot ? `${mmss(ci.leftPeriod)} left in OT` : `${mmss(ci.leftReg)} left`;
  if (Math.abs(margin) <= lg.oneScore && end >= 0.6) reason = `${margin === 0 ? 'Tied' : 'One-score game'}${poss ? ` · ${abbr(game, poss)} has the ball` : ''} · ${left}`;
  return { margin, pressure, facts, boost: boostOn ? X.suspense.nflPossessionBoost : 1, reason, ci };
}

function basketball(detail, tl, end) {
  const game = detail.game;
  const lg = LEAGUE_BY_KEY[game.league];
  const P = X.pressure.basketball;
  const s = scoreAt(tl.scores, end);
  const margin = s.hs - s.as;
  const ci = clockInfo(lg, end);
  let pressure = 0;
  const facts = [];
  // Scoring run in the last ~4 minutes of game time.
  const w0 = end - P.window;
  const before = scoreAt(tl.scores, w0);
  const dh = s.hs - before.hs;
  const da = s.as - before.as;
  const run = Math.max(dh - da, da - dh);
  const runner = dh > da ? 'home' : 'away';
  if (run >= P.runMin && Math.min(dh, da) <= 2) {
    pressure += P.run * clamp(run / 12, 0, 1);
    facts.push(`${abbr(game, runner)} on a ${Math.max(dh, da)}-${Math.min(dh, da)} run`);
  }
  // Lead changes this quarter.
  const qStart = (ci.period - 1) / lg.periods;
  let prev = Math.sign(scoreAt(tl.scores, qStart).hs - scoreAt(tl.scores, qStart).as);
  let lc = 0;
  for (const x of tl.scores) {
    if (x.t <= qStart || x.t > end + 1e-9) continue;
    const sg = Math.sign(x.hs - x.as);
    if (sg !== 0 && prev !== 0 && sg !== prev) lc++;
    if (sg !== 0) prev = sg;
  }
  pressure += P.leadChangeQuarter * lc;
  if (lc >= 2) facts.push(`${lc} lead changes this quarter`);
  // Foul trouble: a starter or top scorer one foul from fouling out (5 NBA, 4 college/WNBA).
  const limit = lg.college || lg.key === 'wnba' ? 4 : 5;
  for (const team of detail.box || []) {
    for (const g of team.groups || []) {
      const pf = g.labels.indexOf('PF');
      const pts = g.labels.indexOf('PTS');
      if (pf < 0) continue;
      const top = [...g.rows].sort((a, b) => (+b.stats[pts] || 0) - (+a.stats[pts] || 0)).slice(0, 3).map((r) => r.id);
      for (const r of g.rows) {
        if ((+r.stats[pf] || 0) >= limit && (r.starter || top.includes(r.id))) {
          pressure += P.foulTrouble;
          facts.push(`${r.short} has ${r.stats[pf]} fouls`);
        }
      }
    }
  }
  const C = X.suspense.basketballClutch;
  const V = X.suspense.basketballVeryClose;
  const minsLeft = ci.ot ? ci.leftPeriod : ci.leftReg;
  let reason = '';
  if ((ci.ot || minsLeft <= V.minutes) && Math.abs(margin) <= V.margin) reason = `${margin === 0 ? 'Tied' : `${Math.abs(margin)}-point game`} · ${mmss(minsLeft)} left${ci.ot ? ' in OT' : ''}`;
  else if ((ci.ot || minsLeft <= C.minutes) && Math.abs(margin) <= C.margin) reason = `Clutch time · ${margin === 0 ? 'tied' : `${Math.abs(margin)}-point game`} · ${mmss(minsLeft)} left`;
  return { margin, pressure, facts, boost: 1, reason, ci };
}

function hockey(detail, tl, end) {
  const game = detail.game;
  const lg = LEAGUE_BY_KEY[game.league];
  const P = X.pressure.hockey;
  const s = scoreAt(tl.scores, end);
  const margin = s.hs - s.as;
  const ci = clockInfo(lg, end);
  const plays = playsUpTo(detail, end);
  let pressure = 0;
  const facts = [];
  // Power play in progress: a minor (2:00, 5:00 major) that hasn't expired or been scored on.
  let pp = null;
  for (const p of plays) {
    if (!/penalty/i.test(p.type || '') || !p.side || /misconduct|penalty shot/i.test(p.text || '')) continue;
    const mins = /major|5 minutes/i.test(p.text || '') ? 5 : /4 minutes|double minor/i.test(p.text || '') ? 4 : 2;
    const t1 = p.t + mins / (lg.periods * lg.periodMinutes);
    const scored = tl.scores.some((x) => x.t > p.t && x.t <= end && x.side && x.side !== p.side);
    if (end < t1 && !(scored && mins <= 4)) pp = { side: p.side === 'home' ? 'away' : 'home' };
  }
  if (pp) { pressure += P.powerPlay; facts.push(`${abbr(game, pp.side)} power play`); }
  // Shots on goal in the last 10 minutes against a normal rate.
  const w0 = end - P.window;
  const shots = plays.filter((p) => p.t > w0 && p.onGoal).length;
  const norm = ((RATING.leagues[game.league]?.shotNorm || 58) * P.window);
  if (shots > norm) pressure += P.shotRate * clamp(shots / norm - 1, 0, 1);
  const pulled = plays.some((p) => p.t > end - 3 / 60 && /pulled|empty net/i.test(p.text || '')) || (!ci.ot && ci.leftReg <= 2 && Math.abs(margin) === 1);
  let reason = '';
  const where = ci.ot ? `${mmss(ci.leftPeriod)} left in OT` : `${mmss(ci.leftPeriod)} left in the ${ordinal(ci.period)}`;
  if (pp && Math.abs(margin) <= 1) reason = `Power play · ${margin === 0 ? 'tied' : 'one-goal game'} · ${where}`;
  else if (pulled && Math.abs(margin) === 1) reason = `Goalie pulled · one-goal game · ${where}`;
  else if (ci.ot && game.seasonType === 3) reason = `Playoff overtime · next goal wins`;
  else if (Math.abs(margin) <= 1 && end >= 2 / 3) reason = `${margin === 0 ? 'Tied' : 'One-goal game'} · ${where}`;
  return { margin, pressure, facts, boost: 1, reason, ci };
}

function soccer(detail, tl, end) {
  const game = detail.game;
  const P = X.pressure.soccer;
  const s = scoreAt(tl.scores, end);
  const margin = s.hs - s.as;
  const plays = playsUpTo(detail, end);
  const w0 = end - P.window;
  const recent = plays.filter((p) => p.t > w0);
  const count = (re) => recent.filter((p) => re.test(`${p.type} ${p.text}`)).length;
  const onTarget = count(/attempt saved|shot-on-target|saved by/i);
  const shotsAll = count(/attempt|shot/i);
  const corners = count(/^corner|\bcorner,/i);
  const saves = count(/saved/i);
  let pressure = P.shot * shotsAll + P.shotOnTarget * onTarget + P.corner * corners + P.save * saves;
  const facts = [];
  if (shotsAll >= 4) facts.push(`${plural(shotsAll, 'shot')} in the last 15 minutes`);
  const reds = (detail.soccer?.keyEvents || []).filter((k) => /red/i.test(k.type || '') && k.t != null && k.t > w0 && k.t <= end).length;
  if (reds) { pressure += P.redCard * reds; facts.push('Red card'); }
  // Two-legged tie: suspense follows the aggregate.
  let aggMargin = null;
  const ser = game.series;
  if (ser?.kind === 'aggregate' && ser.homeAgg != null && ser.awayAgg != null && /2nd leg|second leg/i.test((game.notes || []).join(' '))) {
    const fs = { hs: game.home?.score ?? s.hs, as: game.away?.score ?? s.as };
    aggMargin = (ser.homeAgg - fs.hs + s.hs) - (ser.awayAgg - fs.as + s.as);
  }
  const m = aggMargin ?? margin;
  const minute = end < 1 ? Math.round(end * 90) : null;
  const left = end < 1 ? Math.max(0, 90 - Math.round(end * 90)) : null;
  let reason = '';
  if (end >= 70 / 90 && Math.abs(m) <= 1) {
    const what = m === 0 ? (aggMargin != null ? 'Level on aggregate' : 'Level') : aggMargin != null ? 'One goal in it on aggregate' : 'One goal in it';
    reason = end < 1 ? `${what} · ${left} min left` : end >= 1 && end < 4 / 3 ? `${what} · extra time` : `${what} · stoppage time`;
  }
  void minute;
  return { margin, aggMargin, pressure, facts, boost: 1, reason };
}

function baseball(detail, tl, end, replay) {
  const game = detail.game;
  const P = X.pressure.baseball;
  const s = scoreAt(tl.scores, end);
  const margin = s.hs - s.as;
  const plays = playsUpTo(detail, end);
  const last = plays.at(-1);
  const live = !replay ? game.live?.baseball : null;
  let inning = last?.period || game.period || 1;
  let half = last?.half || 'top';
  let outs = live?.outs ?? last?.outs ?? 0;
  let bases = live ? basesMask(live) : last?.bases ?? 0;
  if (!live && outs >= 3) { outs = 0; bases = 0; if (half === 'top') half = 'bottom'; else { half = 'top'; inning++; } }
  if (inning >= 10 && outs === 0 && bases === 0 && !live && last?.outs >= 3) bases = 2; // extras: runner on 2nd
  let pressure = 0;
  const facts = [];
  if (bases === 7) { pressure += P.basesLoaded; facts.push('Bases loaded'); }
  else if (bases & 6) { pressure += P.scoringPosition; facts.push('Runners in scoring position'); }
  const t = winExpectancyTable();
  let li = null;
  let add = 0;
  const L = X.suspense.mlbLeverage;
  if (t) {
    li = leverageIndex(t, { inning, half, outs, bases, diff: margin });
    if (li >= L.addsFrom) add = Math.min(L.maxAdd, L.perLi * (li - L.addsFrom + 1));
  }
  const baseText = bases === 7 ? 'bases loaded' : bases === 0 ? 'bases empty' : `${[bases & 1 && '1st', bases & 2 && '2nd', bases & 4 && '3rd'].filter(Boolean).join(' & ')}`;
  let reason = '';
  if (li != null && li >= L.reasonFrom) reason = `High-leverage at-bat · ${baseText}, ${plural(outs, 'out')}, ${ordinal(inning)}`;
  else if (Math.abs(margin) <= 1 && inning >= 8) reason = `${margin === 0 ? 'Tied' : 'One-run game'} · ${half === 'top' ? 'top' : 'bottom'} of the ${ordinal(inning)}`;
  return { margin, pressure, facts, boost: 1, add, reason, li, inning, half, outs, bases };
}

/**
 * Situation at `end` (defaults to the timeline's current progress).
 */
export function situation(detail, tl, { end = tl.progress, replay = false } = {}) {
  const game = detail.game;
  const lg = LEAGUE_BY_KEY[game.league];
  const sport = lg.sport;
  let r;
  if (sport === 'football') r = football(detail, tl, end, replay);
  else if (sport === 'basketball') r = basketball(detail, tl, end);
  else if (sport === 'hockey') r = hockey(detail, tl, end);
  else if (sport === 'soccer') r = soccer(detail, tl, end);
  else if (sport === 'baseball') r = baseball(detail, tl, end, replay);
  else r = { margin: 0, pressure: 0, facts: [], boost: 1, reason: '' };
  const wp = wpAt(tl.points, end);
  let three = null;
  const extraTime = end > 1 + 1e-9;
  if (sport === 'soccer' && !(extraTime || soccerKnockout(game))) three = soccerThreeWay(detail, tl, end, scoreAt(tl.scores, end));
  const garbage = garbageLead(lg, r.aggMargin ?? r.margin, end, r.inning ?? 0);
  return {
    sport,
    t: end,
    extraTime,
    wp,
    three,
    boost: r.boost ?? 1,
    add: r.add ?? 0,
    garbage,
    pressure: garbage ? 0 : clamp(r.pressure, 0, 100),
    facts: r.facts || [],
    reason: garbage ? '' : r.reason,
    li: r.li ?? null,
    margin: r.margin,
  };
}
