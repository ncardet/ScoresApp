// App entry: hash router, tab bar, service worker.
//   #/                      Today
//   #/day/2026-11-26        another day
//   #/game/<league>/<id>    game page (F1 sessions add ?e=<eventId>)
//   #/ahead                 Look Ahead (next 14 days of predictions)
//   #/standings[/<league>]  standings & brackets
//   #/settings

import { h, clear, icon } from './ui/dom.js';
import { homeView } from './ui/home.js';
import { gameView } from './ui/game.js';
import { standingsView } from './ui/standings.js';
import { aheadView } from './ui/ahead.js';
import { settingsView } from './ui/settings.js';
import { closeSheet, toast } from './ui/components.js';
import { versionLabel } from '../version.js';
import { checkUpdated } from './core/updated.js';
import { prunePersisted } from './adapters/espn/client.js';
import { initTheme } from './core/theme.js';

// Theme first (index.html already set data-theme before paint; this follows the system live).
initTheme();

const root = document.getElementById('app');
let cleanup = null;
const scrollMemory = new Map();
let currentHash = null;

function parse(hash) {
  const [path, query = ''] = (hash || '#/').replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const q = Object.fromEntries(new URLSearchParams(query));
  if (!parts.length) return { name: 'home', params: {} };
  if (parts[0] === 'day') return { name: 'home', params: { date: parts[1] } };
  if (parts[0] === 'game') return { name: 'game', params: { league: parts[1], id: parts[2], ...q } };
  if (parts[0] === 'ahead') return { name: 'ahead', params: {} };
  if (parts[0] === 'standings') return { name: 'standings', params: { league: parts[1] } };
  if (parts[0] === 'settings') return { name: 'settings', params: {} };
  return { name: 'home', params: {} };
}

const VIEWS = { home: homeView, game: gameView, ahead: aheadView, standings: standingsView, settings: settingsView };

function tabbar(active) {
  const tab = (name, href, label, ic) => h('a', { class: 'tab', href, 'aria-current': active === name ? 'page' : null }, h('span', { class: 'ic' }, icon(ic)), label);
  return h('nav', { class: 'tabbar', 'aria-label': 'Main' },
    tab('home', '#/', 'Today', 'today'),
    tab('ahead', '#/ahead', 'Look Ahead', 'calendar'),
    tab('standings', '#/standings', 'Standings', 'standings'),
    tab('settings', '#/settings', 'Settings', 'settings'));
}

function route() {
  // <main> is the scroller (the tab bar sits below it), so remember its position per screen.
  if (currentHash != null) scrollMemory.set(currentHash, root.querySelector('main')?.scrollTop || 0);
  closeSheet();
  if (cleanup) { try { cleanup(); } catch { /* ignore */ } }
  const { name, params } = parse(location.hash);
  currentHash = location.hash || '#/';
  const container = h('main');
  clear(root).append(container, tabbar(name === 'game' ? 'home' : name));
  cleanup = VIEWS[name](container, params) || null;
  const y = scrollMemory.get(currentHash);
  requestAnimationFrame(() => { container.scrollTop = y || 0; });
}

window.addEventListener('hashchange', route);
// Logos and charts pick colours for the theme: redraw the current screen when it changes.
window.addEventListener('sideline:theme', () => route()); // keeps the scroll position
route();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  // A new deploy's worker takes over straight away (skipWaiting + claim): reload once so the new
  // code runs now rather than on the next open. Not on the first install (no previous controller).
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW registration failed', e));
  });
}

// "Updated to v1.4": once, the first time a new version runs on this phone.
const update = checkUpdated(versionLabel());
if (update) {
  setTimeout(() => {
    toast(`Updated to ${update}`);
    for (const pill of document.querySelectorAll('.brandbar .version-pill')) pill.classList.add('fresh');
    setTimeout(() => document.querySelectorAll('.version-pill.fresh').forEach((p) => p.classList.remove('fresh')), 4000);
  }, 600);
}

// Housekeeping: keep the offline cache bounded.
setTimeout(() => prunePersisted().catch(() => {}), 15000);
