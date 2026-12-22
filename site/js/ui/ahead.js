// Look Ahead: a month calendar (tap a day for its games), then the next 14 days of predictions,
// grouped by day and ordered by Watch Priority, with league / favorites filters and a
// "Circle this one" list of every flagged game still to come (their days are outlined on the calendar).
// Data: data/predictions.json (nightly). Games 0-2 days out are re-predicted with the latest
// odds from the scoreboard when that day is loaded.

import { h, fill, sportIcon, icon } from './dom.js';
import { badgeWithRange, sectionHeader, skeletonList, watchInfo, appHeader, teamMark } from './components.js';
import { loadPredictions, getDay, loadDay, displayRating } from '../app/store.js';
import { bandOf } from '../rating/index.js';
import { monthGrid, monthOf, addMonths, monthTitle, countByDay, upcomingCircled } from '../core/calendar.js';
import { predict } from '../rating/index.js';
import { LEAGUE_BY_KEY, LEAGUES } from '../core/leagues.js';
import { todayKey, addDays, dayLabel, longDayLabel, formatTime } from '../core/time.js';
import { getSettings, favoriteFor, enabledLeagues } from '../core/settings.js';
import { offSeasonLines } from '../core/offseason.js';

const KEY = 'sideline.aheadFilter';
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** A Look Ahead entry for a scoreboard game (days outside data/predictions.json). */
function entryFromGame(g) {
  return { key: g.key, id: g.id, eventId: g.eventId, league: g.league, start: g.start, day: null, gpName: g.gpName, circuit: g.circuit, kind: g.sport === 'racing' && !g.isRace ? 'event' : undefined };
}

function entryGame(e) {
  const lg = LEAGUE_BY_KEY[e.league];
  const team = (t) => t && ({ ...t, name: t.short, logoDark: '' });
  return {
    key: e.key, id: e.id, eventId: e.eventId, league: e.league, sport: lg?.sport, start: e.start, state: 'pre',
    home: team(e.home), away: team(e.away), notes: e.notes || [], neutral: !!e.neutral,
    broadcasts: (e.broadcasts || []).map((name) => ({ name, market: 'national' })), odds: null,
    isRace: e.session === 'Race', circuit: e.circuit, gpName: e.gpName, session: e.session, sessionLabel: 'Race', drivers: [],
  };
}

function aheadRow(e, game, rating, circled = false) {
  const lg = LEAGUE_BY_KEY[e.league];
  const fav = favoriteFor(game);
  const w = watchInfo(game);
  const p = rating?.pred;
  const href = `#/game/${e.league}/${encodeURIComponent(e.id)}${e.eventId ? `?e=${e.eventId}` : ''}`;
  const teams = game.sport === 'racing' || e.kind === 'event'
    ? h('div', { class: 'teams' }, h('div', { class: 'race-title' }, e.kind === 'event' ? e.gpName || e.name || '' : `${e.gpName || 'Grand Prix'} · Race`), h('div', { class: 'race-sub' }, e.circuit || ''))
    : h('div', { class: 'teams' }, (game.sport === 'soccer' ? [game.home, game.away] : [game.away, game.home]).map((t) => h('div', { class: 'team-line' },
      teamMark(t),
      h('div', { class: 'team-name' }, t.rank ? h('span', { class: 'rank' }, t.rank) : null, t.short, fav && String(fav.id) === t.id ? h('span', { class: 'star' }, '★') : null),
      h('span'))));
  return h(lg?.noGamePage ? 'div' : 'a', lg?.noGamePage ? { class: 'game-row static' } : { class: 'game-row', href },
    fav ? h('span', { class: 'fav-flag', 'aria-hidden': 'true' }) : null,
    rating ? badgeWithRange(rating) : h('span', { class: 'badge none' }, '—'),
    h('div', { class: 'ahead-main' }, teams,
      p || circled ? h('div', { class: 'ahead-meta' }, circled ? h('span', { class: 'circle-badge', title: 'Circle this one' }, '◎') : null,
        p ? `${Math.round(p.pGreat * 100)}% chance of Great` : 'Circle this one') : null,
      p?.reasons?.[0] ? h('div', { class: 'ahead-reason' }, p.reasons.slice(0, 2).map((r) => r.text).join(' · ')) : null),
    h('div', { class: 'row-side' },
      h('div', { class: 'league-tag' }, sportIcon(lg?.sport), lg?.short || e.league),
      h('div', { class: 'status' }, formatTime(e.start)),
      p ? h('span', { class: 'horizon' }, p.horizon.label) : null,
      w.status === 'ok' ? h('div', { class: 'watch' }, w.short) : null));
}

const circleTitle = (c) => (c.away && c.home ? `${c.away.short.trim()} at ${c.home.short.trim()}` : c.gpName || 'Race');

export function aheadView(root) {
  let filter = (() => { try { return localStorage.getItem(KEY) || 'all'; } catch { return 'all'; } })();
  const chips = h('div', { class: 'chips', role: 'toolbar', 'aria-label': 'Filter' });
  const cal = h('section', { class: 'card cal', 'aria-label': 'Calendar' });
  const dayPanel = h('div', { class: 'cal-day' });
  const body = h('div');
  let month = monthOf(todayKey());
  let picked = null; // the day tapped on the calendar
  fill(root, h('div', { class: 'view' },
    appHeader({ title: 'Look ahead', meta: 'Next 14 days' }),
    h('div', { class: 'dayhead' }, h('div', { class: 'grow' },
      h('h2', { class: 'big' }, 'Coming up'),
      h('div', { class: 'sub' }, 'Ranked by what is worth watching'))),
    chips,
    cal,
    dayPanel,
    body));
  let alive = true;
  let data = null;

  function setFilter(f) {
    filter = f;
    try { localStorage.setItem(KEY, f); } catch { /* ignore */ }
    render();
  }

  function render() {
    if (!data) { fill(body, skeletonList(6)); return; }
    const today = todayKey();
    const enabled = new Set(enabledLeagues().map((l) => l.key));
    const entries = (data.data?.games || []).filter((e) => enabled.has(e.league) && e.day >= today && e.day <= addDays(today, 14));
    const leagues = LEAGUES.map((l) => l.key).filter((k) => entries.some((e) => e.league === k));
    fill(chips,
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(filter === 'all'), onclick: () => setFilter('all') }, 'All'),
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(filter === 'fav'), onclick: () => setFilter('fav') }, '★ Favorites'),
      leagues.map((k) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(filter === k), onclick: () => setFilter(k) }, sportIcon(LEAGUE_BY_KEY[k].sport), LEAGUE_BY_KEY[k].short)));
    const st = getSettings();
    const favs = st.favorites;
    const rows = [];
    for (const e of entries) {
      let game = entryGame(e);
      // 0-2 days out: use the scoreboard (current odds, injuries) when that day is loaded.
      const live = getDay(e.day).games.get(e.key);
      if (live) {
        if (live.state !== 'pre') continue;
        game = live;
      }
      if (filter === 'fav' && !favoriteFor(game)) continue;
      if (filter !== 'all' && filter !== 'fav' && e.league !== filter) continue;
      // Optional leagues are schedule-only here (no pre-game model).
      const rating = LEAGUE_BY_KEY[e.league]?.optional ? null : predict(game, null, { ...(e.inputs || {}), favorites: favs, services: st.services });
      rows.push({ e, game, rating });
    }
    const byDay = new Map();
    for (const r of rows) {
      if (!byDay.has(r.e.day)) byDay.set(r.e.day, []);
      byDay.get(r.e.day).push(r);
    }
    // Circled games: flagged in the next 14 days (as rated here, with your favorites), then the
    // nightly file's list further out.
    const rowKeys = new Set(rows.map((r) => r.e.key));
    const circle = upcomingCircled([
      ...rows.filter((r) => r.rating?.pred?.circle?.flagged).map((r) => ({ ...r.e, reasons: r.rating.pred.circle.reasons })),
      ...(data.circle || []).filter((c) => enabled.has(c.league) && !rowKeys.has(c.key) && passes(entryGame(c))),
    ], today);
    const circledKeys = new Set(circle.map((c) => c.key));
    renderCalendar(rows, today, enabled, circle, circledKeys);
    const parts = [];
    for (const day of [...byDay.keys()].sort()) {
      const list = byDay.get(day).sort((a, b) => (b.rating?.pred?.priority ?? 0) - (a.rating?.pred?.priority ?? 0));
      const rel = dayLabel(day, today);
      const title = /^(Today|Tomorrow)$/.test(rel) ? `${rel} · ${longDayLabel(day).replace(/^\w+, /, '')}` : longDayLabel(day);
      parts.push(sectionHeader(title, `${list.length} game${list.length === 1 ? '' : 's'}`),
        h('div', { class: 'card list' }, list.map((r) => aheadRow(r.e, r.game, r.rating, circledKeys.has(r.e.key)))));
    }
    if (!rows.length) parts.push(h('div', { class: 'empty' }, h('div', { class: 'big' }, filter === 'fav' ? 'No favorites in the next 14 days' : 'Nothing scheduled'), data.data ? 'Predictions refresh every night.' : "Predictions haven't been published yet (the nightly job writes data/predictions.json)."));
    if (circle.length) {
      parts.push(sectionHeader('Circle this one', `${circle.length} coming up`),
        h('div', { class: 'card list' }, circle.map((c) => h('div', { class: 'circle-row' },
          h('div', { class: 'when' }, sportIcon(LEAGUE_BY_KEY[c.league]?.sport), `${LEAGUE_BY_KEY[c.league]?.short || c.league} · ${longDayLabel(c.day)}`),
          h('div', { class: 'team-name' }, h('span', { class: 'circle-badge' }, '◎'), circleTitle(c)),
          h('div', { class: 'flags' }, c.reasons.join(' · '))))));
    }
    // Leagues with nothing in the next 14 days: one line each, no chip.
    const off = filter === 'all' ? offSeasonLines(data.data?.offSeason, enabledLeagues(), today) : [];
    if (off.length) {
      parts.push(sectionHeader('Off-season', 'next 14 days'),
        h('div', { class: 'card list' }, off.map((o) => h('div', { class: 'off-row' }, sportIcon(o.sport), o.text))));
    }
    if (data.data?.generated_at) parts.push(h('p', { class: 'tiny', style: { margin: '14px 4px' } }, `Predictions generated ${new Date(data.data.generated_at).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} PT. Numbers are objective; order includes your favorites and star power.`));
    fill(body, parts);
  }

  render();
  const refresh = () => loadPredictions().then((d) => { if (!alive) return; data = d; render(); });
  refresh();
  // Reopening the app on this screen (often the next day): drop what has passed, get new predictions.
  const onVisible = () => { if (!document.hidden) refresh(); };
  document.addEventListener('visibilitychange', onVisible);
  // Refresh the next two days' scoreboards so their predictions use current odds.
  for (const d of [todayKey(), addDays(todayKey(), 1), addDays(todayKey(), 2)]) {
    loadDay(d).then(() => { if (alive && data) render(); }).catch(() => {});
  }
  return () => { alive = false; document.removeEventListener('visibilitychange', onVisible); };

  /** Passes the league / favorites chip. */
  function passes(game) {
    if (filter === 'fav') return !!favoriteFor(game);
    return filter === 'all' || game.league === filter;
  }

  /** Scoreboard rows for a day the store has loaded (outside the predictions window). */
  function loadedRows(dayKey, enabled) {
    const day = getDay(dayKey);
    if (!day.loadedOnce) return null;
    const out = [];
    for (const g of day.games.values()) {
      if (!enabled.has(g.league) || !passes(g)) continue;
      out.push({ e: { ...entryFromGame(g), day: dayKey }, game: g, rating: displayRating(day, g.key) });
    }
    return out;
  }

  function renderCalendar(rows, today, enabled, circle, circledKeys) {
    // Known games per day: the predictions window, plus any other day already loaded.
    const known = new Map();
    for (const r of rows) {
      if (!known.has(r.e.day)) known.set(r.e.day, []);
      known.get(r.e.day).push(r);
    }
    const weeksPre = monthGrid(month, today);
    for (const wk of weeksPre) for (const c of wk) {
      if (known.has(c.key)) continue;
      const lr = loadedRows(c.key, enabled);
      if (lr?.length) known.set(c.key, lr);
    }
    const counts = countByDay([...known.entries()].flatMap(([day, list]) => list.map((r) => ({ day, value: r.rating?.value ?? null }))));
    const weeks = monthGrid(month, today, counts);
    const circledDays = new Map();
    for (const c of circle) circledDays.set(c.day, [...(circledDays.get(c.day) || []), circleTitle(c)]);
    const cell = (c) => {
      const circled = circledDays.get(c.key);
      const label = `${longDayLabel(c.key)}: ${c.n ? `${c.n} game${c.n === 1 ? '' : 's'}` : 'no games known'}${circled ? `. Circle this one: ${circled.join(', ')}` : ''}`;
      return h('button', {
        class: 'cal-cell', type: 'button', 'aria-label': label, 'aria-pressed': String(picked === c.key),
        'data-out': c.inMonth ? null : 'true', 'data-today': c.isToday ? 'true' : null, 'data-past': c.past ? 'true' : null, 'data-circled': circled ? 'true' : null,
        onclick: () => pick(c.key, today),
      },
      h('span', { class: 'cal-date' }, c.date),
      c.n ? h('span', { class: 'cal-sub' },
        h('span', { class: 'cal-n' }, c.n),
        c.best != null ? h('span', { class: 'cal-dot', 'data-band': bandOf(c.best).key, title: `Best ${Math.round(c.best)}` }) : null) : null);
    };
    const minMonth = monthOf(addDays(today, -365));
    const maxMonth = monthOf(addDays(today, 365));
    fill(cal,
      h('div', { class: 'cal-head' },
        h('button', { class: 'round-btn', type: 'button', 'aria-label': 'Previous month', disabled: month <= minMonth, onclick: () => { month = addMonths(month, -1); render(); } }, icon('left')),
        h('h3', { class: 'cal-title' }, monthTitle(month)),
        h('button', { class: 'round-btn', type: 'button', 'aria-label': 'Next month', disabled: month >= maxMonth, onclick: () => { month = addMonths(month, 1); render(); } }, icon('right'))),
      h('div', { class: 'cal-grid', role: 'grid' },
        WEEKDAYS.map((d) => h('div', { class: 'cal-wd', 'aria-hidden': 'true' }, d)),
        weeks.flat().map(cell)),
      circledDays.size ? h('p', { class: 'cal-note cal-key tiny' }, h('i', { 'aria-hidden': 'true' }), 'Day with a Circle this one game') : null,
      h('p', { class: 'cal-note tiny' }, 'Counts and dots (best predicted rating) cover the next 14 days. Tap any day to see its games.'));
    renderDay(known, today, circledKeys);
  }

  function pick(dayKey, today) {
    if (dayKey < today) { location.hash = `#/day/${dayKey}`; return; } // past days: that day's results
    picked = picked === dayKey ? null : dayKey;
    if (monthOf(dayKey) !== month) month = monthOf(dayKey);
    render();
    if (picked) requestAnimationFrame(() => dayPanel.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }));
  }

  function renderDay(known, today, circledKeys) {
    if (!picked) { fill(dayPanel); return; }
    const rel = dayLabel(picked, today);
    const title = /^(Today|Tomorrow)$/.test(rel) ? `${rel} · ${longDayLabel(picked).replace(/^\w+, /, '')}` : longDayLabel(picked);
    const list = known.get(picked);
    if (!list) {
      const day = getDay(picked);
      if (!day.loadedOnce) {
        fill(dayPanel, sectionHeader(title, 'loading'), skeletonList(3));
        loadDay(picked).then(() => { if (alive) render(); }).catch(() => {
          if (alive) fill(dayPanel, sectionHeader(title, ''), h('div', { class: 'empty' }, "Couldn't load this day. Check your connection."));
        });
        return;
      }
      fill(dayPanel, sectionHeader(title, 'no games'), h('div', { class: 'card empty-card muted' }, filter === 'all' ? 'Nothing scheduled in your leagues.' : 'Nothing for this filter.'));
      return;
    }
    const sorted = [...list].sort((a, b) => (b.rating?.pred?.priority ?? b.rating?.value ?? 0) - (a.rating?.pred?.priority ?? a.rating?.value ?? 0));
    fill(dayPanel, sectionHeader(title, `${sorted.length} game${sorted.length === 1 ? '' : 's'}`),
      h('div', { class: 'card list' }, sorted.map((r) => aheadRow(r.e, r.game, r.rating, circledKeys.has(r.e.key)))));
  }
}
