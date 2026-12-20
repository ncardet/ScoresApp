#!/usr/bin/env node
// Replays a game's play-by-play step by step under excitement model v2 and plots the displayed
// live rating, Live (before the pre-game blend), banked B, suspense S and pressure P.
// Writes reports/replays/<name>.svg and .csv and prints a table.
//
//   NODE_USE_ENV_PROXY=1 node scripts/replay.mjs --league epl --event 401879204 [--name arsenal-manutd]
//   node scripts/replay.mjs --fixture nfl-2017-super-bowl-li        (a labeled fixture)
//   [--steps 90]

import { mkdir, writeFile } from 'node:fs/promises';
import { ADAPTERS } from '../site/js/adapters/index.js';
import { espnLeague } from '../site/js/adapters/espn/league.js';
import { getJson } from '../site/js/adapters/espn/client.js';
import { parseSummary } from '../site/js/adapters/espn/summary.js';
import { LEAGUE_BY_KEY } from '../site/js/core/leagues.js';
import { rate, getCalibration, predict } from '../site/js/rating/index.js';
import { loadWinExpectancy } from '../site/js/rating/v2/mlbwe.js';
import { loadSuspense } from '../site/js/rating/v2/suspense.js';
import { loadLabeled } from '../test/load-labeled.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };

/** The game as it stood at time t (share of regulation): later plays, goals and WP dropped. */
export function truncate(detail, t) {
  const cut = (arr) => (arr || []).filter((p) => p.t == null || p.t <= t + 1e-9);
  const d = { ...detail, plays: cut(detail.plays), wp: detail.wp ? cut(detail.wp) : null, progressOverride: t };
  if (detail.soccer) d.soccer = { ...detail.soccer, keyEvents: cut(detail.soccer.keyEvents), goals: cut(detail.soccer.goals) };
  const lastScore = [...(d.soccer?.goals || []), ...d.plays].filter((p) => p.hs != null).at(-1);
  const hs = lastScore?.hs ?? 0;
  const as = lastScore?.as ?? 0;
  d.game = {
    ...detail.game, state: 'in', completed: false,
    home: { ...detail.game.home, score: hs, winner: false },
    away: { ...detail.game.away, score: as, winner: false },
    live: null,
  };
  return d;
}

export async function replay(detail, { steps = 90 } = {}) {
  await loadWinExpectancy();
  await loadSuspense();
  const lg = LEAGUE_BY_KEY[detail.game.league];
  const cal = await getCalibration(detail.game.league, 'v2');
  const predicted = predict({ ...detail.game, state: 'pre' }, cal);
  const finalR = rate(detail, cal, { model: 'v2' });
  const end = Math.max(1, finalR.progress || 1);
  const rows = [];
  for (let i = 1; i <= steps; i++) {
    const t = (end * i) / steps;
    if (t >= end - 1e-9) break;
    const r = rate(truncate(detail, t), cal, { model: 'v2', predicted, replay: true, end: t });
    rows.push({ t, display: r.value, live: r.inGame, banked: r.banked, suspense: r.suspense, pressure: r.pressure, now: r.now || '' });
  }
  rows.push({ t: end, display: finalR.value, live: finalR.value, banked: finalR.banked, suspense: null, pressure: null, now: 'Final' });
  return { rows, final: finalR, predicted: predicted?.value, sport: lg.sport, lg };
}

function clockLabel(lg, t) {
  if (lg.sport === 'soccer') return `${Math.round(t * 90)}'`;
  if (lg.sport === 'baseball') return `inn ${Math.min(9, Math.floor(t * 9) + 1)}`;
  const reg = lg.periods * lg.periodMinutes;
  if (t >= 1) return 'OT';
  const el = t * reg;
  const p = Math.min(lg.periods, Math.floor(el / lg.periodMinutes) + 1);
  const left = p * lg.periodMinutes - el;
  return `${lg.periodLabel || 'P'}${p} ${Math.floor(left)}:${String(Math.round((left % 1) * 60)).padStart(2, '0')}`;
}

export function svg(name, res) {
  const W = 760; const H = 300; const L = 40; const B = 30; const T = 30;
  const end = res.rows.at(-1).t;
  const x = (t) => L + ((W - L - 10) * t) / end;
  const y = (v) => T + (H - T - B) * (1 - v / 100);
  const line = (key, color, dash = '') => {
    const pts = res.rows.filter((r) => r[key] != null).map((r) => `${x(r.t).toFixed(1)},${y(r[key]).toFixed(1)}`).join(' ');
    return `<polyline fill="none" stroke="${color}" stroke-width="2" ${dash ? `stroke-dasharray="${dash}"` : ''} points="${pts}"/>`;
  };
  const grid = [40, 65, 85].map((v) => `<line x1="${L}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="#ccc" stroke-dasharray="3 3"/><text x="${L - 4}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#777">${v}</text>`).join('');
  const legend = [['Displayed', '#1b7f5b'], ['Live', '#2b6cb0'], ['Banked B', '#444'], ['Suspense S', '#d97706'], ['Pressure P', '#b91c1c']]
    .map(([l, c], i) => `<rect x="${L + i * 120}" y="8" width="12" height="3" fill="${c}"/><text x="${L + 16 + i * 120}" y="13" font-size="11" fill="#333">${l}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="sans-serif"><rect width="100%" height="100%" fill="#fff"/>${grid}${legend}
${line('pressure', '#b91c1c', '2 3')}${line('suspense', '#d97706', '5 3')}${line('banked', '#444')}${line('live', '#2b6cb0')}${line('display', '#1b7f5b')}
<text x="${L}" y="${H - 8}" font-size="11" fill="#555">${name} · final ${res.final.value} · predicted ${res.predicted ?? '–'}</text></svg>`;
}

async function main() {
  const steps = +arg('steps', 90);
  let detail;
  let name = arg('name');
  if (arg('fixture')) {
    const L = await loadLabeled();
    const hit = L.find((x) => x.fx.slug === arg('fixture'));
    if (!hit) throw new Error(`no fixture ${arg('fixture')}`);
    detail = hit.detail;
    name ||= arg('fixture');
  } else {
    const league = arg('league');
    const a = ADAPTERS[league] || espnLeague(league);
    const res = await getJson(a.urls.summary(arg('event')));
    detail = parseSummary(res.json, league);
    name ||= `${league}-${arg('event')}`;
  }
  const res = await replay(detail, { steps });
  await mkdir('reports/replays', { recursive: true });
  await writeFile(`reports/replays/${name}.svg`, svg(name, res));
  await writeFile(`reports/replays/${name}.csv`, `t,clock,display,live,banked,suspense,pressure,now\n${res.rows.map((r) => [r.t.toFixed(4), clockLabel(res.lg, r.t), r.display, r.live, r.banked, r.suspense ?? '', r.pressure ?? '', `"${r.now}"`].join(',')).join('\n')}\n`);
  for (const r of res.rows.filter((_, i, a) => i % Math.ceil(a.length / 30) === 0 || i === a.length - 1)) {
    console.log(`${clockLabel(res.lg, r.t).padEnd(9)} display ${String(r.display).padStart(3)}  live ${String(r.live).padStart(3)}  B ${String(r.banked).padStart(3)}  S ${String(r.suspense ?? '').padStart(3)}  P ${String(r.pressure ?? '').padStart(3)}  ${r.now}`);
  }
  console.log(`wrote reports/replays/${name}.svg`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
