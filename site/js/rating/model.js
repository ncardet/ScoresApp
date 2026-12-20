// Which excitement model rates games: 'v2' (default) or 'v1' (engine v5, kept for one month so
// the two can be compared). Stored per device; Settings switches it and reloads ratings.

const KEY = 'sideline.excitementModel';
export const MODELS = ['v2', 'v1'];
let current = null;

function read() {
  try { return globalThis.localStorage?.getItem(KEY) || null; } catch { return null; }
}

export function currentModel() {
  if (!current) current = MODELS.includes(read()) ? read() : 'v2';
  return current;
}

export function setModel(m) {
  if (!MODELS.includes(m)) return;
  current = m;
  try { globalThis.localStorage?.setItem(KEY, m); } catch { /* private mode */ }
}
