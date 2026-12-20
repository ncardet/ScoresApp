// Builds site/data/mlb-win-expectancy.json: home win expectancy (WE) and leverage index (LI) by
// inning, half, outs, base state and run difference, Tango-style.
//
// Method (Tom Tango's "WE from run distributions", tangotiger.net/we.html, and The Book ch. 1):
//   1. A plate-appearance Markov chain over the 24 base-out states, with league-average event
//      rates and runner-advancement rules, gives the distribution of runs scored in the rest of a
//      half-inning from each state.
//   2. A dynamic program over innings turns those distributions into the chance the home team
//      wins from every game state (walk-offs end the game; extras start with a runner on 2nd, as
//      in the regular season since 2020).
//   3. LI = expected |change in WE| on the next plate appearance from that state, divided by the
//      average of the same over all plate appearances in simulated games (so LI 1 = average).
// Rates are 2023-2025 MLB league averages per plate appearance (rounded). The run expectancy it
// implies is printed as a check against the published 2020s RE24 matrix (empty, 0 outs ~0.50;
// loaded, 0 outs ~2.3).
//
//   node scripts/build-mlb-we.mjs

import { writeFile } from 'node:fs/promises';

const EV = { out: 0.682, bb: 0.093, single: 0.142, double: 0.045, triple: 0.004, hr: 0.034 };
const ADV = {
  sacFly: 0.42,      // runner on 3rd scores on an out (fewer than 2 outs)
  doublePlay: 0.13,  // runner on 1st, fewer than 2 outs: the out is a double play
  outAdvance2: 0.3,  // runner on 2nd takes 3rd on an out (fewer than 2 outs)
  single2Scores: 0.6,
  single1To3: 0.28,
  double1Scores: 0.42,
};
const MAXR = 15;
const INNINGS = 10;      // innings 1..9 and "extras" (10+ are identical)
const DIFF = 8;          // run difference clamped to -8..+8

// Base state bits: 1 = first, 2 = second, 4 = third.
const on = (b, k) => (b >> k) & 1;

/** Outcomes of one PA from (bases, outs): [{p, bases, outs, runs}]. */
function transitions(b, o) {
  const r1 = on(b, 0), r2 = on(b, 1), r3 = on(b, 2);
  const out = [];
  const add = (p, bases, outs, runs) => { if (p > 0) out.push({ p, bases, outs, runs }); };
  // Outs.
  {
    const p = EV.out;
    if (o < 2 && r1 && o + 2 <= 3) {
      const dp = p * ADV.doublePlay;
      // Double play: batter and runner from first out; others hold (a run scores only if 0 outs).
      const runs = o === 0 && r3 ? 1 : 0;
      const nb = (r2 ? 4 : 0) | (r3 && !runs ? 4 : 0);
      add(dp, o + 2 >= 3 ? 0 : nb, o + 2, o + 2 >= 3 ? 0 : runs);
      singleOut(p - dp);
    } else singleOut(p);
    function singleOut(q) {
      if (o === 2) { add(q, 0, 3, 0); return; }
      if (r3) {
        const sf = q * ADV.sacFly;
        add(sf, b & 3, o + 1, 1);
        q -= sf;
      }
      if (r2 && !r3) {
        const adv = q * ADV.outAdvance2;
        add(adv, (b & 1) | 4, o + 1, 0);
        q -= adv;
      }
      add(q, b, o + 1, 0);
    }
  }
  // Walk / HBP: forced advances.
  {
    let runs = 0;
    let nb;
    if (r1 && r2 && r3) { nb = 7; runs = 1; }
    else if (r1 && r2) nb = 7;
    else if (r1) nb = 3 | (r3 ? 4 : 0);
    else nb = b | 1;
    add(EV.bb, nb, o, runs);
  }
  // Single.
  {
    const base = r3 ? 1 : 0;
    const cases = [];
    const s2 = r2 ? [[ADV.single2Scores, 1, 0], [1 - ADV.single2Scores, 0, 4]] : [[1, 0, 0]];
    for (const [p2, run2, b2] of s2) {
      const third = b2;
      const s1 = r1 ? (third ? [[1, 2]] : [[1 - ADV.single1To3, 2], [ADV.single1To3, 4]]) : [[1, 0]];
      for (const [p1, b1] of s1) cases.push([p2 * p1, base + run2, 1 | b1 | third]);
    }
    for (const [p, runs, nb] of cases) add(EV.single * p, nb, o, runs);
  }
  // Double.
  {
    const runs = r3 + r2;
    if (r1) {
      add(EV.double * ADV.double1Scores, 2, o, runs + 1);
      add(EV.double * (1 - ADV.double1Scores), 2 | 4, o, runs);
    } else add(EV.double, 2, o, runs);
  }
  add(EV.triple, 4, o, r1 + r2 + r3);
  add(EV.hr, 0, o, r1 + r2 + r3 + 1);
  return out;
}

const T = [];
for (let o = 0; o < 3; o++) for (let b = 0; b < 8; b++) T[o * 8 + b] = transitions(b, o);

/** Distribution of runs in the rest of the half-inning from each base-out state (value iteration). */
function runDistributions() {
  let D = Array.from({ length: 24 }, () => new Array(MAXR + 1).fill(0));
  for (let it = 0; it < 200; it++) {
    const N = Array.from({ length: 24 }, () => new Array(MAXR + 1).fill(0));
    for (let s = 0; s < 24; s++) {
      for (const tr of T[s]) {
        if (tr.outs >= 3) { N[s][Math.min(MAXR, tr.runs)] += tr.p; continue; }
        const next = D[tr.outs * 8 + tr.bases];
        for (let k = 0; k <= MAXR; k++) N[s][Math.min(MAXR, k + tr.runs)] += tr.p * next[k];
      }
    }
    D = N;
  }
  // Normalise (truncation mass is negligible).
  return D.map((d) => { const s = d.reduce((a, x) => a + x, 0); return d.map((x) => x / s); });
}

const D = runDistributions();
const RE = D.map((d) => d.reduce((a, p, k) => a + p * k, 0));

// ---------- win expectancy ----------
// V[i][h][d] = P(home wins) at the start of half h (0 top, 1 bottom) of inning i, diff d (home - away).
const clampD = (d) => Math.max(-30, Math.min(30, d));
const memo = new Map();
function startOfHalf(i, h, d) {
  d = clampD(d);
  if (i > 30) return d > 0 ? 1 : d < 0 ? 0 : 0.5;
  const key = `${i}|${h}|${d}`;
  if (memo.has(key)) return memo.get(key);
  // Extras start with a runner on second.
  const s = i >= 10 ? 2 : 0;
  const v = fromState(i, h, 0, s, d);
  memo.set(key, v);
  return v;
}
/** WE from a base-out state inside a half-inning, using the run distribution for the rest of it. */
function fromState(i, h, o, b, d) {
  const dist = D[o * 8 + b];
  let v = 0;
  for (let k = 0; k <= MAXR; k++) {
    const p = dist[k];
    if (!p) continue;
    if (h === 0) {
      const nd = d - k;
      // Bottom of the 9th or later is skipped when the home team already leads.
      v += p * (i >= 9 && nd > 0 ? 1 : startOfHalf(i, 1, nd));
    } else {
      const nd = d + k;
      if (i >= 9) v += p * (nd > 0 ? 1 : nd < 0 ? 0 : startOfHalf(i + 1, 0, 0));
      else v += p * startOfHalf(i + 1, 0, nd);
    }
  }
  return v;
}

// A walk-off ends the game the moment the home team leads, which the end-of-half distribution
// already scores as a win, so WE needs no special case. LI needs the per-PA view:
function weAfter(i, h, o, b, d, tr) {
  const nd = h === 0 ? d - tr.runs : d + tr.runs;
  if (h === 1 && i >= 9 && nd > 0) return 1;
  if (tr.outs >= 3) {
    if (h === 0) return i >= 9 && nd > 0 ? 1 : startOfHalf(i, 1, nd);
    if (i >= 9) return nd > 0 ? 1 : nd < 0 ? 0 : startOfHalf(i + 1, 0, 0);
    return startOfHalf(i + 1, 0, nd);
  }
  return fromState(i, h, tr.outs, tr.bases, nd);
}
function expectedSwing(i, h, o, b, d) {
  const now = fromState(i, h, o, b, d);
  let e = 0;
  for (const tr of T[o * 8 + b]) e += tr.p * Math.abs(weAfter(i, h, o, b, d, tr) - now);
  return e;
}

// LI normaliser: average expected swing over PAs in simulated games (seeded).
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
let sum = 0;
let n = 0;
for (let g = 0; g < 4000; g++) {
  let d = 0;
  for (let i = 1; i <= 12; i++) {
    for (let h = 0; h < 2; h++) {
      if (h === 1 && i >= 9 && d > 0) break;
      let o = 0;
      let b = i >= 10 ? 2 : 0;
      while (o < 3) {
        sum += expectedSwing(Math.min(i, 10), h, o, b, d);
        n++;
        let x = rnd();
        let tr = T[o * 8 + b].at(-1);
        for (const t of T[o * 8 + b]) { if ((x -= t.p) <= 0) { tr = t; break; } }
        d += h === 0 ? -tr.runs : tr.runs;
        o = tr.outs;
        b = tr.bases;
        if (h === 1 && i >= 9 && d > 0) break;
      }
      if (h === 1 && i >= 9 && d > 0) break;
    }
    if (i >= 9 && d !== 0) break;
  }
}
const avgSwing = sum / n;

const r3 = (x) => Math.round(x * 1000) / 1000;
const r2 = (x) => Math.round(x * 100) / 100;
const we = [];
const li = [];
for (let i = 1; i <= INNINGS; i++) {
  const wi = [];
  const lii = [];
  for (let h = 0; h < 2; h++) {
    const wh = [];
    const lh = [];
    for (let o = 0; o < 3; o++) {
      const wo = [];
      const lo = [];
      for (let b = 0; b < 8; b++) {
        const wd = [];
        const ld = [];
        for (let d = -DIFF; d <= DIFF; d++) {
          wd.push(r3(fromState(i, h, o, b, d)));
          ld.push(r2(expectedSwing(i, h, o, b, d) / avgSwing));
        }
        wo.push(wd);
        lo.push(ld);
      }
      wh.push(wo);
      lh.push(lo);
    }
    wi.push(wh);
    lii.push(lh);
  }
  we.push(wi);
  li.push(lii);
}

const out = {
  _about: 'Home win expectancy and leverage index, Tango-style (see scripts/build-mlb-we.mjs and DECISIONS.md). Index: [inning 1..10 (10 = extras)][half 0 top / 1 bottom][outs 0..2][bases bitmask 1st=1 2nd=2 3rd=4][run diff home-away + 8, clamped to -8..+8].',
  source: 'Built with Tom Tango\'s method (tangotiger.net/we.html; The Book, 2007): a base-out Markov chain with 2023-2025 MLB league-average event rates gives run distributions per half-inning, then a dynamic program over innings. Not Tango\'s published numbers.',
  events: EV,
  advancement: ADV,
  runExpectancy: Object.fromEntries([0, 1, 2].flatMap((o) => [0, 1, 2, 3, 4, 5, 6, 7].map((b) => [`${o}out_b${b}`, r3(RE[o * 8 + b])]))),
  diffRange: DIFF,
  we,
  li,
};
await writeFile(new URL('../site/data/mlb-win-expectancy.json', import.meta.url), JSON.stringify(out));
console.log('RE empty/0 out', r3(RE[0]), 'loaded/0 out', r3(RE[7]), 'empty/2 out', r3(RE[16]));
console.log('WE start (top 1, tied)', r3(fromState(1, 0, 0, 0, 0)), 'bottom 9 tied 0 out', r3(fromState(9, 1, 0, 0, 0)), 'bottom 9 down 1, loaded 2 out', r3(fromState(9, 1, 2, 7, -1)));
console.log('LI bottom 9 down 1 loaded 2 out', r2(expectedSwing(9, 1, 2, 7, -1) / avgSwing), 'top 1', r2(expectedSwing(1, 0, 0, 0, 0) / avgSwing));
