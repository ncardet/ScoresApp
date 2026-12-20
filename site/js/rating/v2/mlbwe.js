// MLB win expectancy and leverage index lookups (data/mlb-win-expectancy.json, built by
// scripts/build-mlb-we.mjs). Loaded on demand: only baseball games need it.

let table = null;
let loading = null;

async function readJson(url) {
  if (url.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(url, 'utf8'));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`win expectancy ${res.status}`);
  return res.json();
}

export function loadWinExpectancy() {
  if (table) return Promise.resolve(table);
  if (!loading) {
    loading = readJson(new URL('../../../data/mlb-win-expectancy.json', import.meta.url))
      .then((t) => (table = t))
      .catch(() => null);
  }
  return loading;
}

/** Synchronous access once loaded (null before). */
export const winExpectancyTable = () => table;

export function setWinExpectancy(t) { table = t; }

function idx(t, inning, half, outs, bases, diff) {
  const R = t.diffRange;
  const i = Math.max(1, Math.min(10, inning)) - 1;
  const h = half === 'bottom' || half === 1 ? 1 : 0;
  const o = Math.max(0, Math.min(2, outs | 0));
  const d = Math.max(-R, Math.min(R, diff)) + R;
  return [i, h, o, bases & 7, d];
}

/** Home win expectancy at the start of a plate appearance. */
export function homeWE(t, { inning, half, outs, bases, diff }) {
  const [i, h, o, b, d] = idx(t, inning, half, outs, bases, diff);
  return t.we[i][h][o][b][d];
}

/** Leverage index of the plate appearance (1 = average). */
export function leverageIndex(t, { inning, half, outs, bases, diff }) {
  const [i, h, o, b, d] = idx(t, inning, half, outs, bases, diff);
  return t.li[i][h][o][b][d];
}

export const basesMask = (s) => (s?.onFirst ? 1 : 0) | (s?.onSecond ? 2 : 0) | (s?.onThird ? 4 : 0);
