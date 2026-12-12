#!/usr/bin/env node
// Write site/precache.json: every file the app needs offline (code, styles, config, calibration,
// icons). The service worker caches this list on install. Run by the dev server and by the deploy
// workflow, so it never goes stale.
//
// Also writes a <link rel="modulepreload"> for every module app.js imports (directly or not) into
// index.html, so a first open fetches all the code at once instead of discovering it a few
// levels at a time. The list is deterministic, so re-running it changes nothing unless the
// import graph did.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../site/', import.meta.url));
const INCLUDE = /\.(html|js|css|json|webmanifest|png|svg|woff2|ico)$/;
// Launch screens are read by iOS when the app is added to the Home Screen, never by the page;
// icon-1024 is the archive size, only for stores.
const EXCLUDE = /^(sw\.js|precache\.json|data\/brief\.|data\/ratings\/|data\/elo\/|icons\/splash-|icons\/icon-1024\.png)/;

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p));
    else out.push(relative(ROOT, p).split('\\').join('/'));
  }
  return out;
}

export async function writePrecache() {
  const files = (await walk(ROOT)).filter((f) => INCLUDE.test(f) && !EXCLUDE.test(f)).sort();
  await writeFile(join(ROOT, 'precache.json'), `${JSON.stringify({ files }, null, 1)}\n`);
  return files.length;
}

const IMPORT = /(?:^|[;\s])(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+\.js)['"]|(?:^|[;\s])import\s*['"](\.{1,2}\/[^'"]+\.js)['"]/gm;

/** Every .js module reachable from `entry` by static relative imports, in a stable order. */
export async function moduleGraph(entry = 'js/app.js') {
  const seen = new Set();
  const visit = async (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = await readFile(join(ROOT, file), 'utf8');
    for (const m of src.matchAll(IMPORT)) {
      const spec = m[1] || m[2];
      await visit(posix.normalize(posix.join(posix.dirname(file), spec)));
    }
  };
  await visit(entry);
  return [...seen].sort();
}

const START = '<!-- modulepreload:start (scripts/precache.mjs) -->';
const END = '<!-- modulepreload:end -->';

export async function writeModulePreloads() {
  const file = join(ROOT, 'index.html');
  const html = await readFile(file, 'utf8');
  const i = html.indexOf(START);
  const j = html.indexOf(END);
  if (i < 0 || j < i) throw new Error('index.html: modulepreload markers missing');
  const mods = await moduleGraph();
  const links = mods.map((m) => `  <link rel="modulepreload" href="${m}">`).join('\n');
  const next = `${html.slice(0, i)}${START}\n${links}\n  ${html.slice(j)}`;
  if (next !== html) await writeFile(file, next);
  return mods.length;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writePrecache().then((n) => console.log(`precache.json: ${n} files`));
  writeModulePreloads().then((n) => console.log(`index.html: ${n} modulepreloads`));
}
