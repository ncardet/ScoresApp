// Suspense now (S, 0..100): how much the result could still change from here to the end.
//
//   suspense_raw = 4 * WP * (1 - WP) * leverage(t)          (two-way sports)
//   suspense_raw = drawScale * (1 - max(pH, pD, pA)) * leverage(t)   (sports with a draw)
//
// leverage(t) is piecewise linear through config suspense.leverage (0.6 early, 1.0 at 75% of
// regulation, 1.4 in the final 5%) and suspense.extraTime (1.5) in any extra time. The raw value
// is placed among the sport's own distribution (data/calibration/suspense.json, simulated by
// scripts/build-suspense.mjs) and mapped like the banked score: 52 + 17.5 z.

import { XCFG as X } from './profile.js';
import { percentile } from '../calibrate.js';
import { percentileToRating } from '../score.js';
import { R2 } from './profile.js';

const S = X.suspense;

export function leverage(t, extraTime = false) {
  if (extraTime || t > 1 + 1e-9) return S.extraTime;
  const pts = S.leverage;
  const x = Math.max(0, Math.min(1, t));
  for (let i = 1; i < pts.length; i++) {
    const [t0, v0] = pts[i - 1];
    const [t1, v1] = pts[i];
    if (x <= t1 + 1e-12) return v0 + ((v1 - v0) * (x - t0)) / Math.max(1e-9, t1 - t0);
  }
  return pts.at(-1)[1];
}

/** Uncertainty 0..1: 4 WP(1-WP) for two outcomes, scaled 1 - max(p) with a draw. */
export function uncertainty({ wp, three }) {
  if (three) return Math.min(1, S.drawScale * (1 - Math.max(three.home, three.draw, three.away)));
  const p = Math.min(1, Math.max(0, wp));
  return 4 * p * (1 - p);
}

export function suspenseRaw(state) {
  return uncertainty(state) * leverage(state.t, state.extraTime) * (state.boost ?? 1) + (state.add ?? 0);
}

// ---------- distribution ----------

let table = null;
let loading = null;

async function readJson(url) {
  if (url.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(url, 'utf8'));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`suspense ${res.status}`);
  return res.json();
}

export function loadSuspense() {
  if (table) return Promise.resolve(table);
  if (!loading) {
    loading = readJson(new URL('../../../data/calibration/suspense.json', import.meta.url))
      .then((t) => (table = t))
      .catch(() => null);
  }
  return loading;
}

export function setSuspenseTable(t) { table = t; }

/** suspense_raw -> 0..100 on the sport's own percentiles (fallback: a fixed provisional curve). */
export function suspenseScore(raw, sport) {
  const q = table?.sports?.[sport];
  let p;
  // Ties at the bottom (settled games score exactly 0) take the middle of the tied block.
  if (q?.length >= 20) p = raw <= q[0] ? q.filter((x) => x <= raw).length / (2 * q.length) : percentile(q, raw);
  else p = Math.min(0.998, Math.max(0.002, raw / 1.5)); // provisional: linear in raw
  return Math.max(0, Math.min(100, percentileToRating(p, R2)));
}
