// Month grid for Look Ahead's calendar: weeks (Sunday first) of day cells, each with the games
// known for that day. Pure, so it is unit-tested without a DOM.

const pad = (n) => String(n).padStart(2, '0');

/** "2026-12" for a day key. */
export const monthOf = (dayKey) => dayKey.slice(0, 7);

/** "2026-12" + n months. */
export function addMonths(monthKey, n) {
  const [y, m] = monthKey.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
}

/** "December 2026". */
export function monthTitle(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, 15));
}

/**
 * @param {string} monthKey "YYYY-MM"
 * @param {string} today day key ("YYYY-MM-DD", Pacific)
 * @param {Map<string, {n: number, best: number|null}>} byDay games known per day
 * @returns {{key: string, date: number, inMonth: boolean, isToday: boolean, past: boolean, n: number, best: number|null}[][]}
 */
export function monthGrid(monthKey, today, byDay = new Map()) {
  const [y, m] = monthKey.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = first.getUTCDay(); // Sunday = 0
  const weeks = [];
  const total = Math.ceil((lead + daysIn) / 7) * 7;
  for (let i = 0; i < total; i++) {
    const d = new Date(Date.UTC(y, m - 1, 1 - lead + i));
    const key = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    const info = byDay.get(key);
    if (i % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1].push({
      key, date: d.getUTCDate(), inMonth: d.getUTCMonth() === m - 1, isToday: key === today, past: key < today,
      n: info?.n || 0, best: info?.best ?? null,
    });
  }
  return weeks;
}

/** Fold rows ({day, value}) into the per-day counts monthGrid takes. */
export function countByDay(rows) {
  const out = new Map();
  for (const r of rows) {
    const c = out.get(r.day) || { n: 0, best: null };
    c.n += 1;
    if (r.value != null && (c.best == null || r.value > c.best)) c.best = r.value;
    out.set(r.day, c);
  }
  return out;
}

/**
 * "Circle this one" games still to come, soonest first and once each. The nightly file can be a day
 * or more old, so a game drops off once its day has passed or it has started.
 * @param {{key: string, day: string, start: string}[]} entries
 */
export function upcomingCircled(entries, today, now = Date.now()) {
  const byKey = new Map();
  for (const c of entries) {
    if (byKey.has(c.key) || c.day < today || Date.parse(c.start) <= now) continue;
    byKey.set(c.key, c);
  }
  return [...byKey.values()].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}
