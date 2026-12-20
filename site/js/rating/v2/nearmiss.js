// Near-misses (excitement model v2): moments that would have swung the game but didn't — a
// missed field goal, a missed go-ahead shot, the woodwork, a goal taken off by review, a
// bases-loaded strand late. Each counts as config nearMiss.share (0.5) x the win-probability
// swing it would have caused, added to the swing and biggest-swing bins of the banked score.

import { LEAGUE_BY_KEY } from '../../core/leagues.js';
import RATING from '../../../config/rating.js';
import { XCFG as X } from './profile.js';
import { marginWp, soccerWp, hockeyWp, runsWp, splitRates } from '../wp.js';

function scoreAt(scores, t) {
  let s = scores[0] || { hs: 0, as: 0 };
  for (const x of scores) { if (x.t <= t + 1e-9) s = x; else break; }
  return s;
}

/** Home win chance with a hypothetical margin, from the sport's fallback model. */
function hypoWp(lg, detail, t, diff) {
  const left = Math.max(0.001, 1 - Math.min(t, 1));
  const p = RATING.leagues[lg.key] || {};
  if (lg.sport === 'soccer') {
    const o = detail.odds || detail.game?.odds;
    return soccerWp(diff, left, splitRates(p.goalsPerGame || 2.8, o?.home, o?.away));
  }
  if (lg.sport === 'hockey') return hockeyWp(diff, left, splitRates((p.goalsPerTeam || 3.1) * 2, null, null), 0.5);
  if (lg.sport === 'baseball') return runsWp(diff, left, 4.4, 0);
  return marginWp(diff, left, p.sigma || 12, 0);
}

function swingIf(lg, detail, t, s, side, pts) {
  const d = s.hs - s.as;
  const nd = d + (side === 'home' ? pts : -pts);
  return Math.abs(hypoWp(lg, detail, t, nd) - hypoWp(lg, detail, t, d));
}

/** [{t, dwp, label}] up to `end`. */
export function nearMisses(detail, tl, end = tl.progress) {
  const game = detail.game;
  const lg = LEAGUE_BY_KEY[game.league];
  const out = [];
  const plays = (detail.plays || []).filter((p) => p.t != null && p.t <= end + 1e-9);
  const add = (p, pts, label, side = p.side) => {
    if (!side) return;
    const s = scoreAt(tl.scores, p.t - 1e-6);
    const dwp = swingIf(lg, detail, p.t, s, side, pts);
    if (dwp > 0.01) out.push({ t: p.t, dwp, label });
  };
  for (const p of plays) {
    const txt = `${p.type || ''} ${p.text || ''}`;
    if (lg.sport === 'football') {
      if (/field goal (is )?no good|missed field goal|field goal missed|blocked field goal/i.test(txt)) add(p, 3, 'Missed field goal');
      else if (p.down === 4 && p.yte != null && p.yte <= 30 && /turnover on downs/i.test(txt)) add(p, 3, 'Turnover on downs');
      else if (/touchdown/i.test(txt) && /(reversed|overturned)/i.test(txt)) add(p, 7, 'Touchdown overturned');
    } else if (lg.sport === 'basketball') {
      const reg = lg.periods * lg.periodMinutes;
      const late = p.t >= 1 - 0.5 / reg || (p.t > 1 && ((p.t - 1) * reg) % lg.otMinutes >= lg.otMinutes - 0.5);
      if (late && /misses/i.test(p.text || '') && !/free throw/i.test(p.text || '')) {
        const pts = /three point|3-pt|three-pt/i.test(p.text || '') ? 3 : 2;
        const s = scoreAt(tl.scores, p.t);
        const behind = p.side === 'home' ? s.as - s.hs : s.hs - s.as;
        if (behind >= 0 && behind < pts + 0) add(p, pts, behind === pts - 1 || behind === 0 ? 'Missed go-ahead shot' : 'Missed tying shot');
      } else if (late && /(reversed|overturned)/i.test(p.text || '')) add(p, 2, 'Call reversed on review');
    } else if (lg.sport === 'soccer') {
      if (/hits? the (left |right )?(post|bar|crossbar)|woodwork/i.test(p.text || '')) add(p, 1, 'Hit the woodwork');
      else if (/goal disallowed|no goal|goal (is )?ruled out|var decision: (no goal|goal cancelled)/i.test(p.text || '')) add(p, 1, 'Goal disallowed by VAR');
    } else if (lg.sport === 'hockey') {
      if (/penalty shot/i.test(txt)) add(p, 1, 'Penalty shot');
      else if (/hit (the )?(post|crossbar)|off the (post|crossbar)/i.test(p.text || '')) add(p, 1, 'Hit the post');
      else if (/(goal|challenge).*(overturned|disallowed|no goal)/i.test(p.text || '')) add(p, 1, 'Goal overturned on challenge');
    } else if (lg.sport === 'baseball') {
      if ((p.period || 0) >= 7 && p.outs >= 3 && p.bases === 7) add(p, 2, 'Bases loaded, stranded');
      else if (/out at home|thrown out at home|tagged out at home/i.test(p.text || '')) {
        const s = scoreAt(tl.scores, p.t);
        const behind = p.side === 'home' ? s.as - s.hs : s.hs - s.as;
        if (behind === 1) add(p, 1, 'Tying run out at the plate');
      }
    }
  }
  return out;
}

/** Fold near-misses into base swing bins (copy). */
export function withNearMisses(base, misses) {
  if (!misses.length) return base;
  const share = X.nearMiss.share;
  const swb = [...(base.swb || new Array(11).fill(0))];
  const mxb = [...(base.mxb || new Array(11).fill(0))];
  for (const m of misses) {
    const b = m.t >= 1 ? 10 : Math.min(9, Math.floor(m.t * 10));
    swb[b] += share * m.dwp;
    mxb[b] = Math.max(mxb[b], share * m.dwp);
  }
  return { ...base, swb, mxb };
}
