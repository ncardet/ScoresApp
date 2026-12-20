// App data layer: loads a day's games from every enabled league, rates them, caches what it can.
//
//   - Scoreboards for all enabled leagues are fetched in parallel (ESPN allows CORS).
//   - Pre-game: predicted rating straight from the scoreboard.
//   - Live / final: the game summary is fetched (priority: favorites, live, then finals) and rated.
//   - Final ratings are frozen and stored in IndexedDB, so each finished game is fetched once.
//   - The last loaded day is snapshotted so the app opens instantly and works offline.

import { ADAPTERS } from '../adapters/index.js';
import { getJson } from '../adapters/espn/client.js';
import { getCalibration, predict, rate, engineVersion, currentModel, prepareModel } from '../rating/index.js';
import { rateTennis, predictedTennis } from '../rating/tennis.js';
import { watchPriority } from '../predict/index.js';
import { kvGet, kvSet, kvKeys, kvDel } from '../core/kv.js';
import { enabledLeagues, favoriteTeamIds, favoriteFor, getSettings } from '../core/settings.js';
import { todayKey, addDays } from '../core/time.js';
import { LEAGUE_BY_KEY } from '../core/leagues.js';
import { summaryIsAhead, summaryFresh } from '../core/freshness.js';

const LIVE_DETAIL_TTL = 55 * 1000;
const DETAIL_CONCURRENCY = 4;
const GATHER_MS = 1200; // scoreboards arriving within this window of a load are shown together
const DETAIL_CACHE = 12;
const SNAPSHOT_DAYS = 5;
export const FAVORITE_BOOST = 5; // Watch Priority bonus (config/prediction.json priority.favorite)

const days = new Map(); // dateKey -> DayState
const details = new Map(); // game key -> { detail, at }
const listeners = new Set();

function newDay(dateKey) {
  return {
    dateKey,
    games: new Map(), // key -> game
    ratings: new Map(), // key -> { predicted, current }
    leagues: new Map(), // league -> { at, stale, error }
    pending: new Set(), // keys with a detail request in flight or queued
    loading: false,
    loadedOnce: false,
    fetchedAt: 0,
    snapshotAt: 0,
  };
}

export function getDay(dateKey) {
  if (!days.has(dateKey)) days.set(dateKey, newDay(dateKey));
  return days.get(dateKey);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let scheduled = new Set();
let raf = 0;
function notify(dateKey) {
  scheduled.add(dateKey);
  if (raf) return;
  const run = () => {
    raf = 0;
    const keys = scheduled;
    scheduled = new Set();
    for (const k of keys) for (const fn of listeners) fn(k);
  };
  raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(run) : setTimeout(run, 16);
}

// ---------- snapshot (instant open + offline) ----------

async function restoreSnapshot(day) {
  const snap = await kvGet(`day:${day.dateKey}`).catch(() => null);
  if (!snap || day.games.size) return;
  for (const g of snap.games || []) day.games.set(g.key, g);
  for (const [k, r] of snap.ratings || []) day.ratings.set(k, r);
  for (const [k, s] of snap.leagues || []) day.leagues.set(k, s);
  day.snapshotAt = snap.at || 0;
  day.fetchedAt = snap.at || 0;
  notify(day.dateKey);
}

let saveTimer = null;
function saveSnapshot(day) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const snap = {
      at: day.fetchedAt || Date.now(),
      games: [...day.games.values()],
      ratings: [...day.ratings.entries()],
      leagues: [...day.leagues.entries()],
    };
    await kvSet(`day:${day.dateKey}`, snap).catch(() => {});
    // Keep only the most recent few days.
    const keys = (await kvKeys('day:').catch(() => [])).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - SNAPSHOT_DAYS))) kvDel(k).catch(() => {});
  }, 800);
}

// ---------- ratings ----------

// ---------- pre-game predictions (nightly data/predictions.json + live odds) ----------

let predState = { at: 0, data: null, map: new Map(), circle: [], promise: null };

/** The nightly predictions file (Elo, importance, injuries, weather per upcoming game). */
export async function loadPredictions({ force = false } = {}) {
  if (!force && predState.data && Date.now() - predState.at < 30 * 60e3) return predState;
  if (predState.promise) return predState.promise;
  predState.promise = (async () => {
    try {
      const res = await getJson(new URL('../../data/predictions.json', import.meta.url).href, { timeout: 8000, retries: 0, persist: true });
      const data = res.json || {};
      predState = { at: Date.now(), data, map: new Map((data.games || []).map((g) => [g.key, g])), circle: data.circle || [], promise: null };
    } catch {
      predState = { ...predState, promise: null };
    }
    return predState;
  })();
  return predState.promise;
}

/**
 * Predicted rating for a game: the nightly inputs (Elo, simulation, injuries, weather) re-run
 * against the scoreboard's current odds, so a newly posted line replaces the Elo estimate.
 * Without a nightly entry it still predicts from the odds alone (every term has a fallback).
 */
async function predictedFor(game) {
  if (game.sport === 'racing' && !game.isRace) return null;
  if (LEAGUE_BY_KEY[game.league]?.scheduleOnly) return null;
  if (game.sport === 'tennis') return predictedTennis(game);
  const cal = await getCalibration(game.league);
  const preds = await loadPredictions();
  const entry = preds.map.get(game.key);
  return predict(game, cal, { ...(entry?.inputs || {}), favorites: getSettings().favorites, services: getSettings().services });
}

export { predictedFor };

const finalKey = (game) => `rating:${game.key}:v${engineVersion()}`;

/** Calibration for the active excitement model, with its tables loaded. */
async function ratingCalibration(league) {
  await prepareModel(league);
  return getCalibration(league, currentModel());
}

/** Fill predicted ratings and cached finals; queue detail fetches for live/final games. */
async function rateLeague(day, leagueKey, { quiet = false } = {}) {
  const games = [...day.games.values()].filter((g) => g.league === leagueKey);
  for (const g of games) {
    const r = day.ratings.get(g.key) || { predicted: null, current: null };
    try {
      if (!r.predicted || g.state === 'pre') r.predicted = await predictedFor(g);
    } catch (e) {
      console.warn('predict failed', g.key, e);
    }
    if (g.state === 'post' && !g.canceled && (!r.current || r.current.state !== 'final')) {
      const cached = await kvGet(finalKey(g)).catch(() => null);
      if (cached) r.current = cached;
    }
    // Tennis is rated from the scoreboard's set scores (no detail to fetch).
    if (g.sport === 'tennis' && g.state !== 'pre' && !g.canceled) r.current = rateTennis(g);
    day.ratings.set(g.key, r);
  }
  if (!quiet) notify(day.dateKey);
}

function needsDetail(day, g) {
  if (g.canceled) return false;
  if (g.sport === 'tennis' || LEAGUE_BY_KEY[g.league]?.scheduleOnly) return false;
  if (g.sport === 'racing' && !g.isRace) return false;
  const r = day.ratings.get(g.key);
  if (g.state === 'post') return !r?.current || r.current.state !== 'final';
  if (g.state === 'in') {
    const d = details.get(g.key);
    return !d || Date.now() - d.at > LIVE_DETAIL_TTL;
  }
  return false;
}

const queue = [];
let active = 0;

function priority(day, g) {
  const fav = favoriteFor(g) ? 0 : 1;
  const live = g.state === 'in' ? 0 : 1;
  return fav * 10 + live * 5 + (day.dateKey === todayKey() ? 0 : 1);
}

function enqueueDetails(day) {
  const want = [...day.games.values()].filter((g) => needsDetail(day, g) && !day.pending.has(g.key));
  want.sort((a, b) => priority(day, a) - priority(day, b) || new Date(b.start) - new Date(a.start));
  for (const g of want) {
    day.pending.add(g.key);
    queue.push({ day, key: g.key });
  }
  pump();
  notify(day.dateKey);
}

function pump() {
  while (active < DETAIL_CONCURRENCY && queue.length) {
    const job = queue.shift();
    active++;
    rateFromDetail(job.day, job.key)
      .catch((e) => console.warn('detail failed', job.key, e?.message || e))
      .finally(() => {
        active--;
        job.day.pending.delete(job.key);
        notify(job.day.dateKey);
        pump();
      });
  }
}

async function rateFromDetail(day, key) {
  const game = day.games.get(key);
  if (!game) return;
  const detail = await loadDetail(game);
  const r = day.ratings.get(key) || { predicted: null, current: null };
  const cal = await ratingCalibration(game.league);
  const rating = rate(detail, cal, { predicted: r.predicted });
  // The summary can be ahead of the scoreboard (the game just ended), never behind it: a game only
  // moves forward, so an older live copy can't put a finished game back on the clock.
  if (summaryIsAhead(game, detail.game)) day.games.set(key, { ...game, ...pickStatus(detail.game) });
  if (rating) {
    r.current = rating.state === 'predicted' ? r.current : rating;
    if (rating.state === 'final') kvSet(finalKey(game), rating).catch(() => {});
  }
  day.ratings.set(key, r);
  saveSnapshot(day);
}

function pickStatus(g) {
  const { state, completed, canceled, period, clock, detail, home, away } = g;
  return { state, completed, canceled, period, clock, detail, home, away };
}

/** Load (or reuse) a game's detail. */
/**
 * Load (or reuse) a game's summary. A saved copy is judged by its own state, and is never reused
 * once the scoreboard is past it (a copy taken while live, for a game that has ended).
 * `persist` keeps an offline copy: only for the game page you open, not background ratings.
 */
export async function loadDetail(game, { force = false, persist = false } = {}) {
  const cached = details.get(game.key);
  if (!force && summaryFresh(cached, game, Date.now(), { liveTtl: LIVE_DETAIL_TTL, finalTtl: 6 * 3600e3, otherTtl: 10 * 60e3 })) return cached.detail;
  const a = ADAPTERS[game.league];
  const detail = await a.summary(game, { persist });
  details.delete(game.key);
  details.set(game.key, { detail, at: Date.now() });
  // Parsed summaries are large (1-3 MB each): keep only the most recent few in memory.
  while (details.size > DETAIL_CACHE) details.delete(details.keys().next().value);
  return detail;
}

// ---------- day loading ----------

/**
 * Load a day. Restores the snapshot first, then fetches every enabled league.
 * @returns {Promise<void>} resolves when scoreboards are in (ratings keep arriving after).
 */
export async function loadDay(dateKey, { force = false } = {}) {
  const day = getDay(dateKey);
  if (!day.loadedOnce) await restoreSnapshot(day);
  if (day.loading) return day.loading;
  if (!force && day.fetchedAt && Date.now() - day.fetchedAt < 20 * 1000 && !day.snapshotAt) return undefined;
  const run = (async () => {
    const leagues = enabledLeagues();
    // Scoreboards that arrive within the gather window are applied together and announced once,
    // so the list fills in one step instead of league by league (and a saved list on screen stays
    // put until then). A league slower than the window shows up when it arrives.
    let gathering = true;
    const held = [];
    const apply = async ({ lg, res, err }, quiet) => {
      if (res) {
        for (const [k, g] of day.games) if (g.league === lg.key) day.games.delete(k);
        for (const g of res.games) day.games.set(g.key, g);
        day.leagues.set(lg.key, { at: res.at, stale: !!res.stale, error: null, count: res.games.length });
      } else {
        const prev = day.leagues.get(lg.key);
        day.leagues.set(lg.key, { ...(prev || {}), error: String(err?.message || err), stale: true });
      }
      await rateLeague(day, lg.key, { quiet });
    };
    const release = async () => {
      if (!gathering) return;
      gathering = false;
      for (const item of held.splice(0)) await apply(item, true);
      notify(dateKey);
    };
    const timer = setTimeout(release, GATHER_MS);
    await Promise.all(leagues.map(async (lg) => {
      let item;
      try {
        item = { lg, res: await ADAPTERS[lg.key].scoreboard(dateKey, { favoriteTeamIds: favoriteTeamIds(lg.key), persist: true }) };
      } catch (err) {
        item = { lg, err };
      }
      if (gathering) held.push(item);
      else await apply(item, false);
    }));
    clearTimeout(timer);
    await release();
    // Drop games from leagues the user has hidden since the snapshot.
    const enabled = new Set(leagues.map((l) => l.key));
    for (const [k, g] of day.games) if (!enabled.has(g.league)) day.games.delete(k);
    day.fetchedAt = Date.now();
    day.snapshotAt = 0;
    day.loadedOnce = true;
    enqueueDetails(day);
    saveSnapshot(day);
  })();
  day.loading = run;
  try {
    await run;
  } finally {
    day.loading = false;
    notify(dateKey);
  }
  return undefined;
}

/** Light refresh for auto-update: scoreboards of leagues with live/imminent games, then live details. */
export async function refreshLive(dateKey) {
  const day = getDay(dateKey);
  const soon = Date.now() + 20 * 60e3;
  const leagues = new Set();
  for (const g of day.games.values()) {
    if (g.state === 'in' || (g.state === 'pre' && new Date(g.start).getTime() < soon)) leagues.add(g.league);
  }
  await Promise.all([...leagues].map(async (key) => {
    try {
      const res = await ADAPTERS[key].scoreboard(dateKey, { favoriteTeamIds: favoriteTeamIds(key), persist: true });
      for (const [k, g] of day.games) if (g.league === key) day.games.delete(k);
      for (const g of res.games) day.games.set(g.key, g);
      day.leagues.set(key, { at: res.at, stale: !!res.stale, error: null, count: res.games.length });
      await rateLeague(day, key);
    } catch (e) {
      const prev = day.leagues.get(key);
      day.leagues.set(key, { ...(prev || {}), error: String(e?.message || e), stale: true });
    }
  }));
  day.fetchedAt = Date.now();
  enqueueDetails(day);
  saveSnapshot(day);
  notify(dateKey);
}

/** Auto-refresh is needed while a game is live or about to start (or overdue to start). */
export function hasLive(dateKey) {
  const day = days.get(dateKey);
  if (!day) return false;
  const soon = Date.now() + 5 * 60e3;
  return [...day.games.values()].some((g) => g.state === 'in'
    || (g.state === 'pre' && !g.canceled && new Date(g.start).getTime() < soon && new Date(g.start).getTime() > Date.now() - 3 * 3600e3));
}

/** Displayed rating for a game: live/final when known, else predicted. */
export function displayRating(day, key) {
  const r = day.ratings.get(key);
  const g = day.games.get(key);
  if (!r) return null;
  if (r.current) return r.current;
  if (g?.state === 'pre' || g?.canceled) return r.predicted;
  // Live/final without a computed rating yet: fall back to the prediction (shown with spinner).
  return null;
}

/** Sort key = Watch Priority: rating + favorite + star power + on your services (never shown as the badge). */
export function rankScore(day, game) {
  const rating = displayRating(day, game.key) || day.ratings.get(game.key)?.predicted;
  if (rating?.state === 'predicted' && rating.pred?.priority != null) return rating.pred.priority;
  const st = getSettings();
  return watchPriority(game, rating?.value ?? 45, { favorites: st.favorites, services: st.services }).value;
}

/** Oldest data timestamp across leagues for the "showing data from" banner. */
export function dataStatus(dateKey) {
  const day = days.get(dateKey);
  if (!day) return { stale: false, at: 0, errors: [] };
  const entries = [...day.leagues.entries()];
  const errors = entries.filter(([, s]) => s.error).map(([k]) => k);
  const staleEntries = entries.filter(([, s]) => s.stale);
  const at = staleEntries.length ? Math.min(...staleEntries.map(([, s]) => s.at || Date.now())) : day.fetchedAt;
  return { stale: staleEntries.length > 0 || !!day.snapshotAt, at: at || day.snapshotAt, errors, fetchedAt: day.fetchedAt, fromSnapshot: !!day.snapshotAt };
}

/** Find a game in any loaded day, or fetch it directly (deep links). */
export async function findGame(league, id, { eventId } = {}) {
  for (const day of days.values()) {
    for (const g of day.games.values()) if (g.league === league && g.id === id) return { game: g, day };
  }
  // Not loaded: F1 needs the weekend; team sports can be rebuilt from the summary header.
  if (league === 'f1') {
    const today = todayKey();
    for (const d of [today, addDays(today, -1), addDays(today, 1)]) {
      const res = await ADAPTERS.f1.scoreboard(d).catch(() => null);
      const g = res?.games.find((x) => x.id === id && (!eventId || x.eventId === eventId));
      if (g) return { game: g, day: null };
    }
    return null;
  }
  const lg = LEAGUE_BY_KEY[league];
  if (!lg) return null;
  const a = ADAPTERS[league];
  const detail = await a.summary({ id, league, key: `${league}:${id}` }, { persist: true });
  details.set(detail.game.key, { detail, at: Date.now() });
  return { game: detail.game, day: null, detail };
}

/** Rating for the game page (uses the day state when present). */
export async function ratingForGame(game, detail, day) {
  const cal = await ratingCalibration(game.league);
  const r = day?.ratings.get(game.key) || { predicted: null, current: null };
  if (!r.predicted) r.predicted = await predictedFor(game).catch(() => null);
  let current = r.current;
  if (game.state !== 'pre' && detail) {
    current = rate(detail, cal, { predicted: r.predicted });
    if (current?.state === 'final') kvSet(finalKey(game), current).catch(() => {});
  }
  if (day) { r.current = current?.state === 'predicted' ? r.current : current; day.ratings.set(game.key, r); }
  return { predicted: r.predicted, current: current || null };
}

export async function clearCaches() {
  const keys = await kvKeys('');
  await Promise.all(keys.map((k) => kvDel(k)));
  days.clear();
  details.clear();
}

export function lastUpdate() {
  let at = 0;
  for (const d of days.values()) at = Math.max(at, d.fetchedAt || 0);
  return at;
}

/** Ratings published by the morning-brief job (yesterday's finals), used as a head start. */
export async function prefetchPublishedRatings(dateKey) {
  try {
    const res = await getJson(new URL(`../../data/ratings/${dateKey}.json`, import.meta.url).href, { timeout: 4000, retries: 0 });
    const day = getDay(dateKey);
    for (const [key, rating] of Object.entries(res.json?.ratings || {})) {
      if (String(rating?.engine) !== engineVersion()) continue;
      const r = day.ratings.get(key) || { predicted: null, current: null };
      if (!r.current) { r.current = rating; day.ratings.set(key, r); kvSet(`rating:${key}:v${engineVersion()}`, rating).catch(() => {}); }
    }
    notify(dateKey);
  } catch { /* not published for this date */ }
}

export { getSettings };
