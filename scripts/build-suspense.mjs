// Builds site/data/calibration/suspense.json: per sport, the sorted distribution (200 quantiles)
// of suspense_raw at random moments of simulated games, so live suspense can be placed on the
// sport's own percentiles (the same 52 + 17.5 z curve as the banked score).
//
// Games are simulated with the same win-probability models the app falls back on: Brownian
// margin (basketball, football), runs (baseball), Poisson goals (hockey, soccer; soccer keeps the
// draw as a third outcome). Pre-game edges are drawn at random (home win chance 25-75%).
// Moments are uniform over regulation. Seeded, so reruns are identical.
//
//   node scripts/build-suspense.mjs

import { writeFile } from 'node:fs/promises';
import { marginWp, driftFromProb, runsWp, poissonOutcome, splitRates, normCdf } from '../site/js/rating/wp.js';
import { leverage, uncertainty } from '../site/js/rating/v2/suspense.js';
import X from '../site/config/excitement.json' with { type: 'json' };

const { games: GAMES, seed: SEED, samplesPerGame: K } = X.suspense.simulation;
let seed = SEED;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const poisson = (l) => { let k = 0; let p = Math.exp(-l); let s = p; const u = rnd(); while (u > s && k < 30) { k++; p *= l / k; s += p; } return k; };

function margin(sigma) {
  const out = [];
  for (let g = 0; g < GAMES; g++) {
    const pre = 0.25 + 0.5 * rnd();
    const drift = driftFromProb(pre, sigma);
    const ts = Array.from({ length: K }, () => rnd()).sort((a, b) => a - b);
    let m = 0;
    let t0 = 0;
    for (const t of ts) {
      m += drift * (t - t0) + sigma * Math.sqrt(t - t0) * gauss();
      t0 = t;
      const wp = marginWp(Math.round(m), 1 - t, sigma, drift);
      out.push(uncertainty({ wp }) * leverage(t));
    }
  }
  return out;
}

function runs() {
  const out = [];
  for (let g = 0; g < GAMES; g++) {
    const pre = 0.3 + 0.4 * rnd();
    const drift = driftFromProb(pre, 4.4);
    const ts = Array.from({ length: K }, () => rnd()).sort((a, b) => a - b);
    let m = 0;
    let t0 = 0;
    for (const t of ts) {
      m += drift * (t - t0) + 4.4 * Math.sqrt(t - t0) * gauss();
      t0 = t;
      out.push(uncertainty({ wp: runsWp(Math.round(m), 1 - t, 4.4, drift) }) * leverage(t));
    }
  }
  return out;
}

function goals(total, draw) {
  const out = [];
  for (let g = 0; g < GAMES; g++) {
    const pre = 0.25 + 0.5 * rnd();
    const rates = splitRates(total, pre, 1 - pre);
    const ts = Array.from({ length: K }, () => rnd()).sort((a, b) => a - b);
    let d = 0;
    let t0 = 0;
    for (const t of ts) {
      d += poisson(rates.home * (t - t0)) - poisson(rates.away * (t - t0));
      t0 = t;
      const o = poissonOutcome(d, rates.home * (1 - t), rates.away * (1 - t));
      const state = draw ? { three: { home: o.win, draw: o.draw, away: o.loss } } : { wp: o.win + 0.5 * o.draw };
      out.push(uncertainty(state) * leverage(t));
    }
  }
  return out;
}

const quantiles = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return Array.from({ length: 200 }, (_, i) => +s[Math.floor(((i + 0.5) / 200) * s.length)].toFixed(4));
};

const sports = {
  basketball: quantiles(margin(12)),
  football: quantiles(margin(13.5)),
  baseball: quantiles(runs()),
  hockey: quantiles(goals(6.0, false)),
  soccer: quantiles(goals(X.soccer.goalsPerGame, true)),
};
void normCdf;
await writeFile(new URL('../site/data/calibration/suspense.json', import.meta.url), `${JSON.stringify({ generated: 'scripts/build-suspense.mjs', method: 'simulated moments, uniform over regulation', sports })}\n`);
for (const [k, q] of Object.entries(sports)) console.log(k, 'median', q[100], 'p90', q[180], 'p99', q[198]);
