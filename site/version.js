// The app's version, stamped at deploy time by scripts/stamp-version.mjs ("1.0", "1.1", ...).
// Running locally (unstamped) it reads "dev".
export const VERSION = '__VERSION__';
export const BUILT = '__BUILT__';

const stamped = (s) => !s.startsWith('__');
export const versionLabel = () => (stamped(VERSION) ? `v${VERSION}` : 'dev');
export const builtAt = () => (stamped(BUILT) ? BUILT : null);
