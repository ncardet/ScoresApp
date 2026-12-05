// "Updated to v1.4": remembers the last version this phone ran (localStorage) and says once when
// a new one takes over. Dev builds never announce; the very first run just records the version.

const KEY = 'sideline.version';

/**
 * @param {string} label the running version ("v1.4", or "dev")
 * @param {Storage} [store] localStorage (injectable for tests)
 * @returns {string|null} the label to announce, or null
 */
export function checkUpdated(label, store = globalThis.localStorage) {
  if (!label || label === 'dev') return null;
  let last = null;
  try {
    last = store.getItem(KEY);
    if (last !== label) store.setItem(KEY, label);
  } catch {
    return null; // private mode / storage blocked: say nothing rather than announce every open
  }
  return last && last !== label ? label : null;
}
