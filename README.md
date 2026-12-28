# Sideline

A personal, Thuuz-style sports app: scores, stats and a **0–100 excitement rating** for every game,
as an installable PWA for iPhone. Free to run: GitHub Pages for hosting, GitHub Actions for the daily
morning-brief feed, and free data sources (ESPN's public site API, plus OpenF1 for F1).

- **Today:** your favorites pinned on top, then **Live now** ranked by current excitement, then every
  other game ranked by rating, or by start time with the **Priority | Time** switch (soonest first,
  finished games after). Shows times (Pacific), scores, ratings and where to watch on your
  services. League chips, a date picker, pull-to-refresh, and auto-refresh while games are live. The
  TV button in the top bar hides the games none of your services carry ("Only games I can watch").
- **Game page:** score header; rating with a tap-to-explain sheet; excitement curve; win probability;
  linescore, scoring, box score and play-by-play. Soccer adds FotMob-style xG, match stats, momentum
  and lineups on a pitch. F1 adds classification, leader by lap, safety cars and the title race.
- **Version:** the brand bar shows the running version (v1.0, v1.1, …; every app update adds 0.1).
  After an update takes over you see "Updated to v1.x" once. Tap the pill for when it was published.
- **Look Ahead:** a month calendar on top: each day shows its game count and a dot coloured by its
  best predicted rating; a yellow outline marks days with a "Circle this one" game; tap a day for its games (later days load from ESPN, past days open that
  day's results). Below it, the next 14 days of predictions grouped by day and ordered by Watch Priority, each
  with its horizon label (Prediction, Forecast, Early look), number, likely range and chance of a
  Great game; league and favorites filters; a "Circle this one" list of flagged games further out.
  Leagues with nothing in the next 14 days get one line instead ("WNBA: off-season", "MLB returns
  Feb 19, 2027 (preseason)").
- **Leagues:** NFL, college football, NBA, WNBA, both college basketball leagues, MLB, NHL, Premier
  League, LaLiga, Serie A, Bundesliga, Ligue 1, Eredivisie, Scottish Premiership, Champions League,
  Europa League, Conference League, MLS, NWSL, WSL, Liga F, Première Ligue, Vrouwen Eredivisie and
  F1. (ESPN has no feed for the Frauen-Bundesliga, Serie A Femminile or the Scottish women's
  league.) **Optional leagues**, off until switched on in Settings: the Women's Champions League
  (soccer model), NASCAR Cup (schedule and results), tennis Grand Slam singles (basic rating) and
  UFC (schedule only).
- **Where to watch:** each game shows the first of your services that carries it. A free YouTube
  stream comes first ("Free on YouTube"). Games only on local channels say "Not on your services
  (local TV)". **Settings → What my services cover** lists, per league, which of your services
  carry it and what's missing.
- **Standings:** every league; NFL/NBA/NHL/MLB playoff pictures with the cut line; postseason
  brackets, March Madness and UCL/UEL knockouts when active; F1 drivers and constructors.
- **Morning brief:** `data/brief.json` + `data/brief.md`, refreshed daily, aimed at before 6:45 am PT (later when GitHub starts the job late). See
  [BRIEF_FEED.md](BRIEF_FEED.md).
- **Appearance:** a bold, outlined, Ball.app-inspired look in the "Wasabi and Nori" palette, in
  light and dark. **Settings → Appearance** picks System (follows the phone, switching live), Light
  or Dark.

Ratings: **0–39 Dull · 40–64 OK · 65–84 Good · 85–100 Great.** An outlined badge is a prediction
(with its likely range underneath); a filled badge is live (pulsing) or final (frozen). 50 is a
median game for its league.

Two numbers per game: the badge always shows **Predicted Excitement** (objective, no personal
boosts). Lists are ordered by **Watch Priority** = prediction + 5 for your favorites + 0–4 star power
+ 10 when the game is on one of your services (Settings → My services). With every service off,
nothing gets that boost, so the top games come from everything.

**Live and final ratings (model v2, the default).** While a game is on, the rating mixes what has
happened so far (banked), how much is still at stake (suspense) and recent pressure, and it fades
from the prediction as the game goes on. The final rating is the banked score alone and doesn't
change after the game. All weights are in `site/config/excitement.json`, and the choices behind
them are in `DECISIONS.md`. Settings → Ratings switches back to v1, the model before this change.

## Run locally

Requires Node 20+. Running the app and the tests needs no `npm install`; the only dependencies are
dev tools for rebuilding the app icon (`npm install`, then `npm run icons`).

```bash
npm run dev
```

Open http://localhost:8080. The app calls ESPN directly from the browser.

```bash
npm test
```

The tests run the rating maths on saved games in `test/fixtures` and never hit the network. They
also check the theme: WCAG contrast of the colour tokens, no colour values outside `tokens.css`, and
the System / Light / Dark setting. The setting also has a browser test, which runs only where
Playwright is installed (not in CI).

Other scripts:

| Command | What it does |
|---|---|
| `npm run probe` | Checks every ESPN endpoint for CORS and available fields → `docs/probe-report.md` |
| `npm run backfill` | Re-scores ~220 recent games per league → `site/data/calibration/*.json` (quick refresh) |
| `npm run brief` | Builds `site/data/brief.json` / `brief.md` now (ignores the morning time gate) |
| `node scripts/build-predictions.mjs --force` | Nightly job by hand: Elo, season simulations, `site/data/predictions.json` (`--leagues nfl,epl` for a subset) |
| `node scripts/backfill-targets.mjs` | Backfills 2–3 seasons of post-game ratings per league into `.cache/targets` (resumable; slow the first time) |
| `node scripts/backtest.mjs` | Walk-forward backtest → `reports/backtest.md`; also refits `config/prediction.json` and rewrites the calibration files (`--no-write` to only report) |
| `node scripts/tune-rating.mjs --search 800` | Searches post-game weights against the labeled fixtures (prints; doesn't edit config) |
| `node scripts/labeled-fixtures.mjs [slug …]` | Downloads the labeled sanity games in `test/fixtures/labeled_games.csv` |
| `npm run fixtures` | Re-downloads the test games in `test/fixtures` |
| `npm run check:contrast` | WCAG contrast of every text/background token pair, light and dark (`-- --suggest` proposes fixes) |
| `npm run icons` | Rebuilds the app icon (the Sideline S) from `assets/icon/`: every PNG size, `favicon.ico` and `favicon.svg`, the header mark, the iPhone launch screens and `docs/screenshots/icon/contact-sheet.png` (run `npm install` once first) |
| `npm run screenshots <label>` | Shoots Today, Look Ahead, a game, Standings and Settings in light and dark → `docs/screenshots/theme/<label>-*.png` (needs `npm run dev` and Playwright) |

Behind a corporate HTTPS proxy, run Node scripts with `NODE_USE_ENV_PROXY=1`.

## Deploy (one time)

1. Push this repo to GitHub as a **public** repository (free Pages needs public, or GitHub Pro).
2. **Settings → Pages → Source: GitHub Actions.**
3. Push to `main`. The **Deploy** workflow runs the tests, then publishes `site/` to
   `https://<user>.github.io/<repo>/`.
4. **Actions → Nightly predictions → Run workflow** once, then **Actions → Morning brief → Run
   workflow**, to publish the first `predictions.json` and `brief.json`. After that both run by
   themselves (scheduled for ~2 am PT and ~5 am PT, but GitHub can start them hours late).
5. On your iPhone, open the site in Safari, tap **Share → Add to Home Screen**. iOS keeps the icon
   from when the app was added, so after an icon change, remove the app from the Home Screen and
   add it again to see the new icon.

Workflows:

- `deploy.yml`: runs on every push to `main`.
- `predictions.yml`: runs at 09:37 and 10:37 UTC; the first run of each Pacific day
  builds the file, however late it starts.
  It caches season schedules between runs (actions/cache), commits `predictions.json` and the Elo
  files, and redeploys.
- `brief.yml`: runs at 12:50 and 13:50 UTC. The first run after 4 am Pacific
  each day writes the brief, however late it starts. It commits the brief and redeploys.
- `backfill.yml`: manual. Recalibrates ratings; run it once a season.

## Configuration

Everything you're likely to edit lives in `site/config/`:

| File | What |
|---|---|
| `favorites.js` | Your teams (ESPN team id plus leagues). Pinned on Today, starred, and used by the brief. |
| `services.js` | Your services (`MY_SERVICES`, including free YouTube; `EXTRA_SERVICES` such as Fubo for beIN and DAZN, off until switched on), which networks each carries (`NETWORKS`, `ALIASES`), Paramount+ plan (`PARAMOUNT_PREMIUM`), preference order, each league's usual networks and your known gaps (for Settings → What my services cover). |
| `rating.js` | Post-game component weights and amplifiers, bands, calibration curve, novelty bonuses, rivalries. |
| `../css/tokens.css` | Every colour, light and dark: surfaces, text, wasabi, salmon accent and the excitement bands. The only file with colour values; run `npm run check:contrast` after editing. |
| `prediction.json` | Pre-game model: base rates, k, per-sport term tables, Elo settings, horizons, ranges, brief settings, and the backtest's fitted values (`fitted`). |
| `teams.json` | Star power (0–4) per team, for Watch Priority. |

- **Find an ESPN team id:** easiest is **Settings → Add a team** in the app. Otherwise, soccer and
  college team pages show it in the URL (`espn.com/soccer/club/_/id/364/liverpool` → `364`), and
  `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams` lists ids for any league.
- **Settings in the app** (favorites, services, leagues, optional leagues) are stored on the phone.
  Use **Copy favorites as config** to paste them into `favorites.js` so the morning brief matches, and
  **Copy brief setting as config** for `brief.includeOptional` / `brief.optionalLeagues` in
  `prediction.json` (optional leagues stay out of the brief unless they're listed there).
- **New broadcasters:** the morning brief logs any broadcaster name `services.js` doesn't map to
  `site/data/unmapped-networks.json`, so new local channels and YouTube channels can be mapped.
- **Weights** can be changed freely: calibration files store raw component values, so percentiles are
  recomputed with the new weights on load. Run `npm test` afterwards to check the classics still rate
  Great. Bump `version` in `rating.js` when you change the maths, so cached final ratings are recomputed.

## How the rating works

Engine v5 follows a teardown of 73 all-time great games: what makes a game Great is mostly *when*
it was decided. Each game is measured on the components below (each 0–1), combined with per-sport
weights in `rating.js`, and placed as a percentile among up to 1,500 backfilled games of the same
league (`site/data/calibration/`). The percentile becomes 52 + 17.5·z, so the median game is 52 and
the top ~3% are 85+. Bonuses are added, the same past games are re-ranked on the total, and stakes
multiply only the part above 50.

| Component | What it measures |
|---|---|
| Decided late (finish) | When the last lead change or tie came, or the last time the winner's win probability was under 90%, if later. exp(−6·(1 − τ)), +0.10 for a walk-off, buzzer-beater or stoppage-time winner. |
| Biggest single swing | The largest one-play change in win probability, late-weighted, or how unlikely the swing was for the side it helped. |
| Comeback | How low the winner's win probability fell, on a log scale (0.5% = full credit), counting more when the low point came late. |
| Momentum swings (GEI) | Σ\|ΔWin probability\| normalized by game length, sampled every 0.5% of the game, weighted e^{kt} toward the end. |
| Late closeness | Share of the final 20% (plus OT) within one score or with win probability between 30% and 70%. |
| Late lead changes | Lead changes plus half for ties in the final 20% and overtime: 1 − e^{−0.6·n}. |
| Quality, pace | Team quality and scoring versus league norms: lift the rest by at most 10%, never subtract. |

- **Bonuses (rating points):** overtime scaled by how rare it is in the sport (NFL/NBA/college
  basketball +7, MLB extras +6, NHL regular season +3.7, NHL playoff OT +6, soccer extra time +6 and
  penalties +4 more), an upset bonus up to +8 for an underdog winning a close game, and up to +8 for
  other rare moments (no-hitters, hat tricks...).
- **Stakes:** ×1.00 regular season up to ×1.30 for winner-take-all (Game 7, Super Bowl, finals, gold
  medal games, an F1 title decider), applied above 50 only, so a dull final stays dull.
- **Win probability:** ESPN's per-play value is used for NFL, college football, NBA, both college
  basketball leagues and MLB. NHL and soccer use Poisson models from score and time remaining;
  details are in `site/js/rating/wp.js` and DECISIONS.md.
- **Predicted:** see the next section.
- **Live:** w × predicted + (1 − w) × measured so far, w = (1 − progress)². It freezes at the final.
- **F1:** only races are rated: on-track lead changes and passes (pit-stop reshuffles don't count),
  the P1–P2 gap late, how far back the winner was (recovery depth), safety cars and red flags, a
  bonus for a sub-second finish and for late neutralisations, and championship stakes.
- **Explanations:** the sheet lists the components that drove the number, e.g. "Came back from 19
  down · Decided in the final moments · Go-ahead score in the final seconds".

## How predictions work

Before kickoff each game starts at a league base rate (the league's median rating minus what the
terms add on average, kept separately for the playoffs) and pre-game terms move it up or down (`site/js/predict/`, values in
`config/prediction.json`):

- **Closeness:** the betting line (moneylines with the bookmaker margin removed, or the spread), else
  our own Elo. Coin flips score up, heavy favorites score down ("Heavy favorite (−13.5): blowout risk").
- **Quality** (both teams' Elo percentiles or AP ranks), **importance** (how much the game moves each
  team's playoff/title/relegation odds in a 10,000-run season simulation), **stakes** (playoffs,
  knockouts, second legs), **style** (both teams' scoring environment), **narrative** (rivalries,
  primetime, national TV), **availability** (star or QB out, MLB aces, NHL backup goalies) and
  **weather** (F1 rain, NFL wind/snow, MLB rain).
- **Blowout guard:** a heavy favorite can't be rescued by stakes or narrative (capped at +4).
- Predicted = Base + k × (Raw − Base), with k per league from the backtest; women's college basketball
  uses a ridge regression on the same features because it clearly won out of sample there.
- Each prediction has a **likely range** (the middle half of backtest outcomes for that league and
  horizon) and **P(Great) / P(Dull)** from per-league logistic fits. Pre-game information explains
  only a small part of how exciting a game turns out, so ranges are wide; the useful part is the
  ranking.
- **Horizons:** 0–2 days *Prediction*, 3–7 *Forecast*, 8–14 *Early look* (rounded to 5), 15+ days only a
  **Circle this one** flag when two of five rules hit (two top-20% teams or AP top 10, top-10% stakes,
  a rivalry, a favorite against a quality opponent, a marquee slot).

`reports/backtest.md` has the walk-forward results per league and horizon against three baselines
(constant, spread-only, quality + importance), including where the model doesn't beat them.

## When ESPN changes something

ESPN's API is undocumented. All ESPN knowledge lives in `site/js/adapters/`:

```
adapters/
  espn/client.js     fetch, retries, offline fallback
  espn/parse.js      scoreboard JSON → Game
  espn/summary.js    game summary JSON → GameDetail (plays, win probability, box score, soccer)
  espn/standings.js  standings JSON
  espn/college.js    AP Top 25 + favorites filtering, March Madness
  espn/postseason.js bracket data
  espn/league.js     builds one league's adapter
  nba.js, epl.js …   one file per league (override anything league-specific here)
  f1.js              ESPN schedule/standings + OpenF1 race data
```

If something breaks:

1. Run `npm run probe` and read `docs/probe-report.md`. It shows which endpoints fail (HTTP status),
   whether CORS still allows the browser, and which fields disappeared.
2. **A whole endpoint moved:** change the URL in `espn/league.js`, or override it in that league's file.
3. **A field moved:** fix the parser (`parse.js`, `summary.js` or `standings.js`). The normalized
   model doesn't change, so the UI and rating engine are untouched.
4. **CORS removed:** the app can't call ESPN from the browser any more. The fix is a small free proxy
   (e.g. a Cloudflare Worker that adds `Access-Control-Allow-Origin`). Point `espn/league.js` at it.
5. Run `npm test`. If summaries changed shape, refresh the saved games with `npm run fixtures`.
6. If ratings look off after a data change, re-run **Recalibrate ratings** (`backfill.yml`).

Signs of trouble in the app: a "Couldn't reach ESPN; showing data from …" banner, ratings stuck on
spinners, or a stale **Last data update** in Settings. If `brief.json` has a `date` that isn't today,
or its `errors` list isn't empty, check the Actions tab.

## Project layout

```
site/                 published to GitHub Pages
  index.html, sw.js, manifest.webmanifest, icons/, fonts/ (Barlow Condensed)
  css/                tokens.css (every colour), app.css
  js/core/theme.js    System / Light / Dark setting
  config/             favorites, services, rating weights, prediction model, star teams
  js/app.js           router
  js/app/store.js     loads days, rates and predicts games, caches
  js/ui/              home, game, look ahead, standings, settings, charts
  js/rating/          win-probability models, components, calibration, explanations, F1
  js/predict/         Elo, season simulation, odds, pre-game terms, predictor
  js/adapters/        all external data access (see above)
  data/               calibration/, predictions.json, elo/, brief.json, brief.md, ratings/
scripts/              probe, backfill, brief, predictions, backtest, tuner, fixtures, dev server,
                      icons, contrast check, screenshots
  lib/                season history, Elo walk, standings structure, stats, calibration rows
assets/icon/          app icon sources (Sideline S SVGs; npm run icons builds the rest)
reports/backtest.md   walk-forward backtest (regenerated by scripts/backtest.mjs)
test/                 node:test suites + saved ESPN games + labeled sanity fixtures
.github/workflows/    deploy, nightly predictions, morning brief, recalibration
```
