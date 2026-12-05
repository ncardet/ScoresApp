// Stamps site/version.js with the app version at deploy time (.github/workflows/deploy.yml).
//
// Version 1.n: n counts the commits after BASE that change the app itself, so the nightly
// "Predictions" / "Morning brief" commits (site/data) and the fitted model numbers
// (site/config/prediction.json) don't bump it. The first release after BASE is 1.0, the next 1.1.
//
//   node scripts/stamp-version.mjs            stamp site/version.js
//   node scripts/stamp-version.mjs --print    just print the version
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

/** The commit just before version 1.0 (rating engine v5). */
export const BASE = '88126fe340bb072483930c3bfaf1983c18825e25';
export const APP_PATHS = ['site', ':!site/data', ':!site/config/prediction.json'];

/** Commits after BASE that touch the app -> "1.n". 0 or 1 such commits is 1.0. */
export function versionFromCount(n) {
  return `1.${Math.max(0, n - 1)}`;
}

export function appCommitCount(cwd = process.cwd()) {
  const out = execFileSync('git', ['rev-list', '--count', `${BASE}..HEAD`, '--', ...APP_PATHS], { cwd, encoding: 'utf8' });
  return Number(out.trim());
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const version = versionFromCount(appCommitCount());
  if (process.argv.includes('--print')) {
    console.log(version);
  } else {
    const file = new URL('../site/version.js', import.meta.url);
    const built = new Date().toISOString();
    const src = readFileSync(file, 'utf8').replace("'__VERSION__'", `'${version}'`).replace("'__BUILT__'", `'${built}'`);
    writeFileSync(file, src);
    console.log(`version ${version} (built ${built})`);
  }
}
