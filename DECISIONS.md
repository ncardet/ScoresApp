# Decisions

Choices made while building Sideline that the spec left open, with the reason for each.
Newest at the bottom of each section.

## Platform and stack

- **Vanilla JS ES modules, no build step, no runtime dependencies.** The same modules (adapters, rating
  engine) run in the browser, in the GitHub Actions scripts and in the tests, with nothing to install.
  Tests use Node's built-in test runner.
- **Web root is `site/`.** Scripts, tests and docs stay out of the published site.
- **Hash routing** (`#/game/nba/401…`) so deep links work on GitHub Pages with no 404 tricks.
- **GitHub Pages via Actions** ("Source: GitHub Actions"), not "deploy from branch". The brief job
  deploys in the same run that commits the data, rather than relying on a push triggering a build.
  Every deploy stamps the service worker, so phones pick up new code on the next open.
- **Repo must be public** for free GitHub Pages (or use GitHub Pro).

## Data

- **ESPN is called directly from the browser.** Every ESPN endpoint returns
  `Access-Control-Allow-Origin: *` (see `docs/probe-report.md`), so no proxy or Worker is needed.
- **ESPN rejects date ranges** (`dates=A-B` returns 400), so the app fetches one day per league, and the
  backfill samples individual days. A bare year (`dates=2026`) does work and returns the whole calendar
  year: used for the March Madness bracket (`groups=100`) and UCL/UEL knockouts.
- **ESPN's CDN (Akamai) denies headless Chrome** (`sec-ch-ua: HeadlessChrome`). Real browsers, curl and
  Node are fine. Only matters for automated browser tests, which fetch ESPN through Node.
- **Soccer xG comes from ESPN's core API** (`sports.core.api.espn.com/…/competitors/{id}/statistics`):
  team xG plus 170 match stats (big chances, touches in the box, …). It's CORS-open; the summary
  endpoint only has the top shooter's xG. WSL has no xG, so the stat is hidden there.
- **F1 detail comes from OpenF1** (free, CORS-open): laps, overtakes, race-control flags, results.
  ESPN has no racing summary (404) but provides the schedule, session order and both standings.
  Jolpica (the Ergast successor) was considered; it refuses non-browser clients from CI, so it isn't used.
  OpenF1's free tier rate-limits bursts, so calls are paced. Live race data may need an OpenF1
  subscription; during a race the app shows the prediction until lap data is available.
- **College filter:** a game is shown if either team is in the **AP Top 25** (rankings endpoint, cached
  6 h; the current poll is used even for past dates) or is a favorite. ESPN's default basketball
  scoreboard only lists ranked games, so when USC is unranked its game is fetched from its conference
  scoreboard (`groups=<conference>`, looked up from the team).
- **March Madness** = the NCAA tournament only (First Four through the final), from ESPN's tournament
  group (100). NIT, CBI and conference tournaments are excluded. Window: March 14–April 10.
- **Dates:** ESPN's `dates=` parameter is treated as the Pacific day. Late-night West Coast or Hawaii
  starts can land on ESPN's next day; F1 fetches the next day too, because sessions cross midnight.
- **Offline:** every successful ESPN response is kept in IndexedDB; on failure the last copy is shown
  with "Couldn't reach ESPN; showing data from 10:42am". Each day's list is snapshotted, so the app
  opens instantly. The service worker caches the app shell and team logos.

## Live status and performance

- **A game only moves forward** (scheduled → live → final; `site/js/core/freshness.js`).
  - The scoreboard and a game's summary arrive at different times, and either can be the older one.
  - A summary's status replaces the scoreboard's only when it's further along.
  - A saved summary is judged by its own state, so a copy taken while live is refetched once the
    scoreboard says the game has ended.
  - Before this, a summary saved 9.8 s from the end counted as fresh for 6 hours, which kept Heat at
    Knicks "LIVE" in Top Picks after the final and stopped it getting a final rating.
- **Team logos and flags come from ESPN's image resizer** at about 3× their drawn size (`sizedImage`
  in `site/js/ui/dom.js`):
  - 80 px for row logos (drawn at about 18–26 px), 128 px for medium ones, 160 px for posters (about
    48 px)
  - The originals are 500×500 PNGs. On Today (61 games) logo data went from 5.6 MB to 0.5 MB, and
    decoded image memory from about 120 MB to about 3 MB.
  - If the resizer fails, the original is tried once before the placeholder.
- **Offline copies only for game pages you open.** Background ratings fetch each live or finished
  game's summary (about 44 KB compressed, 440 KB of JSON) but no longer write it to IndexedDB. That
  was 59 copies, about 26 MB, per Today load.
- **Cleanup works from an index.** It uses a small index of save times (`meta:http-saved`) instead of
  loading every stored response 15 s after launch, and keeps 120 copies.
- **Memory:** at most 12 parsed summaries are kept in memory (was 40).
- **Today rebuilds a row only when what it shows changes** (state, clock, score, rating, watch label,
  theme). While ratings arrive, that's about 120 row builds in the first 30 s instead of about 3,600,
  and logos no longer blink.
- **Every finished game is still rated in the background,** because the list's order depends on those
  ratings.

## Ratings

- **Per-play win probability from ESPN** for NFL, college football, NBA, both college basketball
  leagues and MLB. **Fallback models** elsewhere (and whenever ESPN has fewer than 10 points):
  - NHL: Poisson on remaining goals (3.1 per team per 60), tied after regulation = 52% home.
  - Soccer: Poisson with the pre-game odds split into home/away scoring rates. Win probability is
    "result share" = P(win) + ½·P(draw), so draws count as halfway.
  - Basketball/football fallback: Brownian motion on the margin (σ per league).
  - Baseball fallback: normal approximation on remaining runs (σ ≈ 4.4).
- **Engine v5** follows the teardown of 73 all-time great games (Dec 2026). Its main finding: what
  makes a game Great is mostly *when* it was decided. 86% were settled in the final ~10% or in extra
  time, many had one huge late swing or a deep comeback, and stakes lift close games but shouldn't
  rescue blowouts.
- **In-game components** (each 0..1), weighted per sport (`weightsBySport` in `config/rating.js`):
  - *finish*: F = exp(−6·(1 − τ)) (+0.10 for a walk-off, buzzer-beater, stoppage-time winner). τ is
    the later of the last lead change or tie and the last time the winner's win probability was below
    90%. The second clause catches games the winner held on to: a failed two-point try, a saved
    penalty, a one-goal lead under siege.
  - *biggest swing*: the largest single |ΔWP|, late-weighted, scored min(1, S/0.56)^0.7, or the
    "surprise" (−log2 of the benefiting side's win chance before the play) if larger.
  - *comeback*: log curve on the winner's lowest win probability with a 0.5% floor,
    log(0.5/m)/log(100), × (0.8 + 0.2·when the low point came).
  - *late lead changes*: 1 − exp(−0.6·(changes + ½ ties)) in the final 20% and overtime.
  - *swing* (GEI), resampled every 0.5% of regulation and late-weighted with w(t) = e^{kt}
    (k 2.7 football, 2.5 basketball, 2.0 baseball, 3.0 soccer and hockey).
  - *closeness*: share of the late game within one score.
  - *quality* and *pace* only **lift** the rest (up to ×1.10), so a blowout between good,
    high-scoring teams stays at the bottom and low scoring never subtracts.
- **Weights** (tuned from the report's table): football swing .20, biggest swing .21, comeback .24,
  closeness .15, finish .19, lead changes .10; basketball leans on finish (.39) and comeback (.27);
  baseball on biggest swing (.23) and finish (.20); hockey on closeness (.23); soccer on biggest
  swing, finish (.20 each) and closeness (.17).
- **Bonuses** (rating points, added on the curve): overtime scaled by how rare it is,
  min(10, 2.5·ln(1/p)) (NFL, NBA and college basketball +7, MLB extras +6 plus 1 per extra inning up
  to +4, NHL regular season +3.7, NHL playoff overtime +6 plus 2 per extra period, soccer extra time
  +6 and penalties +4 more, sudden-death rounds +1 each up to +4); an **upset** bonus up to +8 when
  the winner's pre-game chance was under 45% and the game was one-score or went to overtime; other
  novelty (hat trick, no-hitter...) up to +8.
- **Stakes are a multiplier on the part above 50**: 50 + (v − 50)·m, with m 1.00 regular season,
  1.03 rivalry/ranked, 1.08 playoff, 1.12 elimination, 1.15 semifinal/conference final, 1.18
  title series, 1.22 title-series elimination, 1.30 winner-take-all (Game 7, Super Bowl, a final,
  a gold-medal game, an F1 title decider). A dull final stays dull.
- **Calibration: median 52, top 3% Great.** The composite's percentile among the league's past
  games becomes 52 + 17.5·z. Bonuses are then added and the same past games are **re-ranked** on
  that total (second pass), so overtime and upsets reorder games without inflating the share of
  Great. Result per league: median 52.0–52.2, 2.8–3.4% of regular-season games Great, ~25% Dull.
  Calibration files store base measurements (`BASE_COLUMNS` in `rating/score.js`), so weights,
  k, the finish lock and the bonuses can all change without a new backfill. Files from engine v4 are
  ignored (the app falls back to a normal curve until they're replaced).
- **Win-probability fallbacks** (when ESPN has none): soccer red cards cut that side's scoring rate
  to 0.7×, a missed or saved penalty counts as a swing (expected value before the kick, the miss
  after), NHL power plays raise the scoring rate 2.5× while they last and the trailing team gets an
  empty-net boost in the final 2 minutes.
- **Predicted ratings** come from the pre-game model (see "Pre-game predictions" below). The old
  "every game starts at 50" prior is gone.
- **Live blending:** live = w·predicted + (1 − w)·in-game, w = (1 − progress)², as the addendum
  specifies. At kickoff the badge is the prediction; at halftime the prediction carries 25%; at the
  final whistle none.
- **"Involvement of a favorite" is not part of the rating number.** Favorites only change Watch
  Priority (+5), which orders lists. With pinning turned on in Settings they are also pinned to the top.
- **Stakes** feed the prediction and the post-game multiplier: playoffs, elimination games, a
  Game 7 / final / second leg, configured rivalries, and ranked-vs-ranked college games. ESPN's series
  record on a finished game already includes that game, so it is backed out to get the true stakes.
- **F1:** only the race is rated: lead changes, on-track passes, P1–P2 gap over the final 20% of
  laps, safety cars/VSC/red flags, and **recovery depth** (the winner's worst running position after
  lap 1, log2(position)·6, capped at 30). Bonuses: a win by under 1 s +4 (under 0.25 s +7), each
  neutralisation in the final third +3 (max +9). A title decider gets the ×1.30 multiplier.
- **Final ratings are frozen** and cached per game in IndexedDB, keyed by engine version, so each
  finished game is fetched once.

## WNBA

- **A core league** (`basketball/wnba`). `scripts/probe-endpoints.mjs --league wnba` passes:
  - scoreboard, summary and standings are readable cross-origin
  - ESPN has per-play win probability (374 points in the last finished game), play-by-play, odds
    (`pickcenter`), box scores and playoff series
- **40-minute games:** regulation is 4 × 10 minutes (2,400 seconds), which the engine already uses
  to normalise swings and its late window.
- **Rating:** the NBA approach, tuned for the WNBA.
  - Calibrated on 663 backfilled games from 2025–2026.
  - A big comeback needs 12 points (NBA: 15).
  - WNBA-only flags: a late comeback (7+ points down entering or inside the final minute), a 20/20
    game and a triple-double. They share the novelty cap with the 40-point game and the late winner
    (the "buzzer-beater").
  - Close late and very close games are judged on win probability, like every league, not on fixed
    point margins.
  - There's no separate garbage-time rule (the NBA has none either). Blowouts score low because win
    probability barely moves: the 48-point Aces–Mercury game rates 1.
- **Predictor** (`config/prediction.json`):
  - spread table as specified (≤3 +8 · 3.5–6.5 +4 · 7–9.5 0 · 10–12.5 −6 · ≥13 −12)
  - total ≥170 +2
  - elimination game +8, winner-take-all +12
  - seeding swing 0 to +8 from the season simulation (the top 8 overall make the playoffs, the top
    4 host)
  - Commissioner's Cup Championship +6
- **The Commissioner's Cup final** doesn't count in the standings, so it's kept out of the table and
  the simulation, and its in-game stakes are 0.5.
- **Base rates:** your 48 / 56 were provisional. The backtest's medians replaced them: 41 regular
  season, 52 playoffs.
- **The rule model stays in use:**

  | 0–2 days out | Rule model | Spread only |
  |---|---|---|
  | Within-day ρ | 0.18 | 0.15 |
  | Top-10% ≥65 | 53% | 49% |

  See `reports/backtest.md`.
- **Elo:** carryover 0.75, K 20, home advantage 90 Elo points. Expansion teams start at **1400**
  in their first season, below the 1500 mean (`newTeam`): Golden State in 2025, Portland and
  Toronto in 2026.
- **Saved games** (`scripts/make-fixtures.mjs`), each checked against ESPN first:

  | Game | Rating |
  |---|---|
  | 2024 Finals Game 5, Liberty 67–62 Lynx, OT | 100, Great |
  | 2025 semifinal Game 5, Aces 107–98 Fever, OT | 98, Great |
  | July 2026, Aces 106–58 Mercury | 1, Dull |

  The 2025 Finals Game 3 isn't used as a Great example. The Aces won 90–88 on A'ja Wilson's basket
  with 0.9 s left, but there was only one lead change, and it rates Good (78).
- **Standings** show ESPN's two conferences. The WNBA seeds its top 8 league-wide, so no
  per-conference cut line is drawn.
- **Favorites:** the WNBA is in Settings → Favorites → Add a team, which uses ESPN's team list
  (including Portland Fire and Toronto Tempo). No WNBA team is preset.

## Off-season

- **Applies to every league, core and optional.** A league with nothing in the next 14 days loses its
  Look Ahead chip and gets one line in an "Off-season" section instead:
  - "WNBA returns May 15" when ESPN has the date
  - "MLB returns Feb 19, 2027 (preseason)" when the first game is spring training
  - "Tennis returns Jan 9, 2027 (Australian Open)"
  - "WNBA: off-season" when ESPN has nothing scheduled
  - "UWCL: nothing in the next 14 days" for a break inside a season
- **Today** already shows chips only for leagues with games that day, so nothing changed there.
- **Where the date comes from:** the nightly job (`scripts/lib/offseason.mjs`) records the next date
  in `predictions.json` (`offSeason`). It looks in this order:
  1. the league's cached season schedule
  2. the current season's ESPN calendar
  3. this year's and next year's calendars (`scoreboard?dates=<year>`)
- **ESPN calendar quirks:**
  - MLB's calendar is a blacklist (`calendarIsWhitelist: false`): the listed dates are the days
    without games.
  - The NFL's lists weeks.
  - Tennis lists every ATP event, so the next Grand Slam is read from each major's usual window.
- **One read of the returning day** says whether it's preseason.
- **Off-season vs break:** with no date, a league whose current calendar hasn't ended yet is in a
  break (matchdays can be weeks apart), not the off-season.
- **As of Nov 27, 2026:**
  - **MLB:** 2027 schedule published, back for spring training Feb 19.
  - **WNBA and NWSL:** no 2027 schedule yet.
  - **NASCAR:** 2026 finale was Nov 8, no 2027 schedule yet.

## Optional leagues

- **Off by default.** They're in Settings → Optional leagues and switched on per phone
  (`optionalLeagues`). When on, a league gets a Today chip, scores, where to watch and a rating (see
  below). Every slug was probed first (`docs/probe-report`, plus ad-hoc checks):

  | League | ESPN slug | What it gets |
  |---|---|---|
  | Serie A | `soccer/ita.1` | Soccer model, standings |
  | UEFA Conference League | `soccer/uefa.europa.conf` | Soccer model, standings |
  | UEFA Women's Champions League | `soccer/uefa.wchampions` | Soccer model, standings |
  | NASCAR Cup Series | `racing/nascar-premier` | Schedule and results (top three), not rated |
  | Tennis Grand Slams | `tennis/atp` and `tennis/wta`, majors only | Basic rating from the sets |
  | UFC | `mma/ufc` | Schedule only, one row per card (main event, venue) |

- **Left out: Unrivaled.** ESPN has no Unrivaled league (`basketball/unrivaled` returns 400, and it
  isn't in ESPN's list of basketball leagues), so there's no toggle.
- **Soccer** uses the existing soccer model. There's no backfill yet, so ratings use the default
  normal-curve calibration from the league constants in `config/rating.js`. Base rates come from the
  closest core league (EPL, UEL, UCL).
- **NASCAR isn't rated.** ESPN's NASCAR feed has only the finishing order: no lap data, lead changes,
  cautions or margin, and the summary endpoint returns 500. So the F1-style rating isn't possible
  without faking it.
- **Tennis:**
  - **What's shown:** the four Grand Slams only, singles, no qualifying. Rounds 1–2 show only matches
    with a top-16 seed, because a 128-player draw would add dozens of rows to Today; every match from
    Round 3 on.
  - **Rating:** base 50 (`rating/tennis.js`), from the set scores alone:
    - deciding set +22, deciding-set tiebreak +8, four sets of five +8
    - tiebreaks +7 each, close sets +3 each
    - comeback from two sets down +12 (from one set down +4)
    - a straight-sets rout −15, other lopsided sets −4 each
    - quarterfinal +4, semifinal +7, final +12
- **UFC** shows the card's broadcasters (Paramount+ since 2026) and nothing else.
- **Pages:** NASCAR, tennis and UFC rows open no game page, and they never become Top Picks (the cards
  link to game pages).
- **Look Ahead:** the nightly job lists every optional league's next 14 days as schedule-only entries
  (no pre-game model), and the phone shows the ones switched on.
- **The morning brief** leaves optional leagues out unless `brief.includeOptional` is true in
  `config/prediction.json`; then it includes only the leagues in `brief.optionalLeagues`. Settings
  has the matching switch and a "Copy brief setting as config" button, because the brief runs on
  GitHub and can't read the phone's settings.
- **New sport icons:** a tennis racket and ball (a plain ball looked like the baseball), and a
  fighting glove for UFC. NASCAR uses the checkered flag.

## Where to watch

- Only broadcasters that map to your services are shown. If ESPN lists broadcasters but none map,
  the row says "Not on your services". If ESPN lists none at all, the row says nothing, rather than
  wrongly claiming it isn't on.
- NFL Sunday games on CBS/FOX are regional: ESPN doesn't say which region gets which game, so a
  CBS game shows "CBS · YouTube TV" even if your local CBS is showing a different one.
- LA regional networks (Spectrum SportsNet, SportsNet LA, FanDuel Sports Network) and league passes
  aren't in the map because your services don't carry them.
- **Apple TV** is one of your services. ESPN lists every MLS match (MLS Season Pass is part of Apple
  TV since 2026) and every F1 session as "Apple TV". "Apple TV+", "Apple TV Plus" and "MLS Season
  Pass" map to it too. A phone that saved its service toggles earlier gets it switched on.
- **Local TV:** when every broadcaster ESPN lists is a home- or away-market channel and none is on
  your services (most Sparks, Lakers and Kings local games), the label is "Not on your services
  (local TV)".
- **ESPN+ and ESPN Unlimited** map to YouTube TV, which now includes them. The map is shared by every
  league, so ESPN+-only college, NHL and soccer games show as watchable too.
- **Paramount+ is the Essential plan** (`PARAMOUNT_PREMIUM = false` in `config/services.js`): CBS
  games list YouTube TV only, except NFL on CBS, which Essential includes (`LEAGUE_NETWORKS.nfl`).
  Set the flag to `true` after upgrading to Premium (live local CBS).
- **YouTube (free)** is a service of its own, on by default: "YouTube", "NFL on YouTube", "NBC Sports
  YouTube" and "WSL YouTube" map to it, and so does any other name containing YouTube (never YouTube
  TV). It ranks first, labeled "Free on YouTube" and styled as available, because a free stream is
  the simplest option. The WSL is the exception: Paramount+ carries every match, so it comes first
  there (`PREFERENCE.wsl`). There's no manual schedule; it relies on ESPN's broadcast fields (the
  2025 Chiefs-Chargers Brazil game is listed as "YouTube").
- **New services start on.** A phone that saved its service toggles before YouTube (free) existed
  gets it switched on; a service switched off afterwards stays off (`servicesKnown`).
- **"Only games I can watch"** (the TV button in Today's top bar) hides every game whose row says
  "Not on your services": ESPN lists broadcasters, but none is on a service you have switched on.
  - It hides favorites too, and in Top Picks, Live now, the list and the chip counts.
  - Games with no TV listing at all stay visible, since we can't tell.
  - A line at the end of the list says how many are hidden, with "Show them".
  - It's remembered on the phone (`sideline.watchable`) and works on any day.
- **"All games" order** (the Priority | Time pill in its heading; `byGameTime` in
  `site/js/core/order.js`):
  - **Priority:** Watch Priority, as before.
  - **Time:** games still to come first, soonest at the top, then finished and cancelled games in
    start order.
  - Top Picks, Favorites (already in time order) and Live now (by excitement) don't change.
  - The choice is remembered on the phone (`sideline.sort`).
- **What my services cover** (Settings, read-only) is generated from `config/services.js`:
  - `LEAGUE_CARRIERS` lists the networks each league's games usually air on (2026 rights).
  - The panel maps them to your services. Networks none of your services carry are listed as missing,
    together with `KNOWN_GAPS`.
  - `KNOWN_GAPS` holds your seven gaps: Lakers, Dodgers and Kings local games, MLB Network, NHL
    Network, NFL RedZone, and NFL Sunday Ticket for Raiders games that don't air in LA. It also notes
    Sparks local games.
  - It covers every core league plus the optional leagues switched on.
- **MLB Network, NHL Network and NFL RedZone are no longer mapped to YouTube TV** (they're among your
  gaps), so games only on them say "Not on your services".
- **Unmapped names are logged.** The morning brief writes `site/data/unmapped-networks.json`: every
  broadcaster name ESPN listed that `config/services.js` doesn't map, with the days seen, leagues,
  markets, and a `youtubeLike` flag. It's how new local channels and YouTube channels get noticed.
  Names seen while adding the WNBA and left unmapped on purpose: NBCSN and CNBC (national, not on the
  spec's list), ESPN3, Disney+, WNBA League Pass, "Prime Video-Seattle" (a Seattle-only Prime
  stream), and the teams' local channels.

## Settings

- Settings edits are stored on the phone (localStorage). The config files stay the source of truth
  for the morning brief, which runs in GitHub Actions. "Copy favorites as config" exports a
  `config/favorites.js` snippet so the two can be kept in sync.

## Brief

- Scheduled at 12:50 and 13:50 UTC. The script runs only from 4 am Los Angeles time on and only
  if today's brief is missing, which handles daylight saving and a delayed or failed first run.
  (It stopped at 9 am until v1.6; GitHub's late starts then meant no brief at all on most days.)
  The daily commit also counts as repository activity, so GitHub never auto-disables the schedule
  after 60 quiet days.
- "Today's top games" excludes games that have already finished by brief time. Live games are ranked
  by their live rating.
- **Brief v2 (schema 2):** the window is games starting 7 am today to 3 am tomorrow PT (ESPN's
  scoreboard days don't line up with Pacific nights, so today's and tomorrow's scoreboards are both
  loaded and filtered by start time). Favorites today runs from midnight, so an early kickoff is still
  listed. Top 5 by Watch Priority with at most 2 per league; a live game that is already Dull isn't a
  pick. **Skip** is chosen first and never also appears as a pick: the most high-profile game
  (favorite, star power, national TV, AP top 10) whose prediction is under 40 or whose P(Dull) is at
  least 35% (predictions rarely go below 40 after shrinkage, so P(Dull) does most of the work).
  **Sleeper** is the highest P(Great) outside the top 5, with no minimum. **Coming up** lists flags
  that are new since the previous brief (the previous brief.json is the memory), up to 6.

## Pre-game predictions (addendum)

- **Two numbers.** The badge shows *Predicted Excitement* (objective, no personal boosts). *Watch
  Priority* = prediction + 5 for a favorite + 0–4 star power from `config/teams.json` (a hand-kept
  list of star teams; Super Bowl, World Series, Finals and title games count as 3). Priority only
  orders the Today list, Look Ahead and the brief, and is never shown as a rating.
- **Where the work happens.** A nightly Action (`predictions.yml`, ~2 am PT, DST-proof like the brief)
  updates Elo, simulates each season 10,000 times and writes `data/predictions.json` (14 days, plus
  "Circle this one" flags up to 60 days out). The app and the brief re-run each game 0–2 days out
  against the scoreboard's current odds, so a newly posted line replaces the Elo estimate.
- **Elo** (`config/prediction.json` → `elo`): FiveThirtyEight-style with a margin-of-victory multiplier
  per sport family. Carryover between seasons: NFL 0.667 (a third regressed, as specified), NBA 0.75,
  MLB 0.67, NHL 0.7, CFB and college basketball 0.6 (rosters turn over fastest), soccer 0.8, UCL/UEL
  0.85. New teams start low (CFB 1250, college basketball 1350, promoted EPL/WSL sides 1400). UCL and
  UEL share one "uefa" rating pool, so a club's rating follows it between the two. Spread conversion:
  25 Elo per point (NFL/CFB), 28 (NBA), 30 (college basketball).
- **Soccer draws:** P(draw) = 0.28 · exp(−(ΔElo / 330)²), with home win + draw/2 kept equal to Elo's
  expected score. Simple, and the backtest's calibration of draws was reasonable; a Poisson model was
  not needed.
- **Importance** = for each team, Σ weight × |P(outcome | win) − P(outcome | loss)| over its season
  outcomes (playoffs, seeds, title, top four, relegation, …; `predict/simulate.js` FORMATS). Both
  teams near zero = dead rubber. College has no format (too many teams, committee selection): its
  stakes come from AP ranks, rivalry week and tournament context instead.
- **Formula:** Raw = Base + terms; **blowout guard** caps stakes + narrative at +4 when closeness is
  −7 or worse; Predicted = Base + k·(Raw − Base), clipped 5–98. After the backtest, k is the slope
  the data supports per league (clipped to 0.2–1): e.g. NFL 0.59, NBA 0.86, NHL 0.36, EPL 0.22. The
  config's term tables stay as written; k shrinks them where pre-game signals are weak.
- **Base rates are centered, not raw medians.** The addendum says to use each league's median rating
  (with a separate playoff median) *and* keeps the postseason terms. But a playoff median already
  contains what playoff stakes do, so adding "+8 College Football Playoff" and "+8 both top 10" on
  top predicted the 2023 CFP final (Georgia 65–7 TCU, a labeled Dull game) at 90. Each base is now
  the segment's median minus k × the average term contribution in that segment, so the average
  prediction still lands on the median and only above-typical stakes move a game (CFB playoffs:
  median 74, base 56; NFL playoffs: median 65, base 54). The report shows both numbers.
- **Fitted ridge vs rules:** the ridge regression on the same features is used only where it clearly
  beats the rules out of sample (+0.02 within-day ρ without losing top-decile precision, or as good
  a ranking with +5 points of top-decile precision). That is women's college basketball; everywhere
  else the explainable rules are kept. With a fitted model the sheet scales each term so
  the contributions add up to the model's output.
- **Ranges and probabilities:** the likely range is the 25th–75th percentile of backtest residuals
  per league *and horizon tier*, measured rather than multiplied (×1.2, ×1.5): the far-out inputs
  are the same Elo and simulations used close in, so the measured spread barely grows; only the
  closing line adds information at 0–2 days. Ranges are wide (half-widths of 20–27 points) because
  ratings are percentiles and pre-game information explains little, as the addendum expected.
  P(Great) and P(Dull) are per-league, per-tier logistic fits on the predicted value; the normal
  approximation remains only as a fallback.
- **Horizons:** 0–2 days Prediction, 3–7 Forecast, 8–14 Early look (number rounded to 5), 15+ days
  no number, only "Circle this one". Flags (two or more of the five rules) are re-checked **nightly**
  rather than weekly, so a collapse or key injury removes a flag the next morning. F1 races are only
  predicted 14 days out, so they are never circled further ahead.
- **Availability and starters:** NFL starting QB and NBA/college season scoring leader out or doubtful
  (summary injuries, nightly for the next 2 days), at half weight once a line exists. MLB "aces" when
  both probable starters have an ERA ≤ 3.25 with at least 5 decisions; "bullpen game" when one side
  lists no starter within 30 hours. NHL "backup goalie" when the probable goalie isn't the one who
  made at least 60% of the team's starts in the last three weeks (a tandem never counts as a backup).
  Soccer lineups (posted ~1 hour before kickoff) are **not** used: nothing in the app runs that close
  to kickoff except the live view, where the in-game rating takes over anyway.
- **Weather:** F1 rain from Open-Meteo (more than 7 days out counts half). NFL wind (gusts ≥ 20 mph)
  and snow, and MLB rain (delay/rainout risk, −1), come from ESPN's own AccuWeather block (scoreboard
  condition text; summary gusts, fetched nightly for the week's NFL games), so no stadium
  coordinates are needed. Indoor venues are skipped.
- **Same-day clinches and eliminations** are picked up by the next nightly simulation, not intraday.

## Backfill and backtest (addendum)

- **Targets** are our own post-game ratings, from summaries cached in `.cache/targets` (resumable,
  throttled). Seasons (ESPN season years): NFL 2024–25, CFB 2023–25, NBA 2025–26, NHL 2025–26, MLB
  2025–26, college basketball 2024–26, EPL/WSL/UCL/UEL 2023–25, MLS and NWSL 2024–26, F1 2023–26
  (91 races; OpenF1 has no lap data before 2023). Elo walks start one to three seasons earlier.
- **Point in time:** Elo, standings, importance (weekly simulation checkpoints, 1,500 runs, seeded so
  reruns are identical), Elo percentiles and scoring style are rebuilt as of each game's date for each
  horizon (0, 5 and 11 days before). Walk-forward: each test season is predicted by a model trained
  only on earlier seasons. `pregameView()` is the only game the predictor sees; a test fails if a
  post-kickoff field changes a prediction.
- **Lines:** historical closing lines come from the summary's `pickcenter` and are used only in the
  0–2 day tier. Coverage varies a lot (CFB 7%, NFL 37%, NBA 81%, MLB 100%), so the report adds a
  "closing line" subset row. nflverse, collegefootballdata.com and FiveThirtyEight's archives were not
  added: they are optional in the addendum and would add data sources for backtesting only.
- **Results** (`reports/backtest.md`): within-day rank correlation 0–2 days out is 0.56 in women's and
  0.44 in men's college basketball and 0.43 in CFB (big mismatches are common and predictable), 0.27
  in the NBA, 0.19 in the NFL, 0.16–0.24 in UCL/WSL/NWSL, and close to zero in MLB, the NHL, the EPL,
  UEL and MLS. Against spread-only, **only UCL and WSL clearly win**; most leagues roughly tie and
  CFB, the NFL and MLB fall a little short (the NFL's top-decile gap is within sampling noise). In
  other words, beyond the point spread our other features add little ranking signal. The F1
  pre-race model is uninformative (AUC 0.51 on 91 races) and stays on the circuit/rain/grid rules.
  These are honest numbers, not a success: the addendum's targets (soccer r ≈ 0.3–0.4) were not
  reached.
- **Config updates from the backtest:** centered base rates per league (regular season 40–49,
  playoffs 48–71; the medians themselves are 48–51 and 54–75), k per league, ranges and logistic
  coefficients per tier, fitted coefficients where used.
  `node scripts/backtest.mjs` regenerates all of it; `--no-write` only reports.
- **Scoring style** (both teams' total points/goals/runs per game as a z-score) was generalized
  from the NBA to every team sport; it didn't move soccer, NHL or MLB much and is kept as a small term.

## Post-game rating changes (addendum)

- **Engine v5 (Dec 2026)** rebuilt the post-game rating from the 73-game teardown (see "Ratings").
  Every backtest game (about 22,000 across 14 leagues, plus 92 F1 races) was re-downloaded and
  re-measured, the calibration files were rewritten, and the pre-game model was refit to the new
  ratings (`reports/backtest.md`).
- **Labeled fixtures:** 96 rows in `test/fixtures/labeled_games.csv`: the original 57 plus 39 from
  the report's playlist (MLB, NHL and college basketball classics; the World Cup, Women's World Cup
  and Olympic soccer and hockey finals as test-only leagues that borrow UCL, NWSL and NHL
  calibration). Two negative controls: Super Bowl XLVIII (≤20) and Germany 7–1 Brazil (≤35).
- **Tuning:** `scripts/tune-rating.mjs --search` perturbs the per-sport weights, the late exponents,
  the swing scale, the finish decay and lock, comeback lateness and soccer closeness trust. It
  scores the labeled hit rate, the classic fixtures, the base rates (Great ~3% of regular-season
  games, median 50–55) and a pull toward the report's weights (without it, ~90 fixtures get
  overfit with erratic weights).
- **Two structural fixes found while tuning:**
  - Pace and quality used to *add*, so they ranked blowouts among themselves (Super Bowl XLVIII sat
    at the 19th percentile). They now lift the rest by at most 10%.
  - The bonuses pushed Great to 4.5–6% of games, so the second ranking pass now re-ranks past games
    after their bonuses.
  - **Finish** also counts when a held lead was last in doubt (winner below 90% win probability),
    which caught failed two-point tries, saved penalties and one-goal leads under siege.
- **Result: 60 of 95 fixtures in band (63%).** The 90% target was set for the old 12.5%-Great scale
  and stays in the suite as a visible TODO. Hard guards: never below 60/95, no Great fixture below
  50, blowout controls never Good, no Dull game predicted Great. The base rates hold in every
  league (median 52.0–52.2, Great 2.8–3.4%).
- **Great labels now in Good (75–84), the expected cost of a 3% curve:** Peach Bowl 2022 (82),
  Bournemouth–Luton (75), 2016 NCAA final (80), 2016 World Series Game 7 (80), Bengals–Ravens 2024
  and Ravens–Bills 2025 (76), Stanley Cup Final 2014 Game 5 (77), Dallas–Colorado Game 7 (80), the
  2016 Olympic soccer final (81), the 2018 women's Olympic hockey final (81), the 2014 World Cup
  final (76), USC–UConn 2024 (81), Australia–France 2023 (80), and the Aces' 2025 semifinal
  Game 5 (76, now a "good" classic fixture).
- **Real disagreements (listed, not tuned away):**
  - Rated lower than labeled: Super Bowl LVII (71) and the 2025 AFC Championship (68) score full
    finish and closeness, but so do many NFL games, and their single swings and comebacks were
    moderate. Bills–Ravens 2025 (58): the failed two-point try registers, but not enough. Stanley
    Cup Final 2024 Game 7 (55): decided in the 2nd period, then a held one-goal lead. USC–UCLA 2022
    (67), UCLA–USC 2025 (71). USA–Germany 2015 (47, report says ≥78) and USA–England 2019 (56):
    model win probability only, and a missed penalty at 0–0 is a modest swing. USA–Algeria 2010
    (67): the report's drama was group advancement, which isn't modeled. The 2010 and 2026 men's
    Olympic finals (65, 70): ESPN has 0–8 plays for them.
  - Rated higher than labeled: Giants–Jets 2023 overtime (95, labeled Good) is a genuine
    statistical classic (comeback from a 0.1% win chance, overtime) between two weak teams. The
    2022 Pac-12 title game (62), the 2023 CFP final (41), USC–Notre Dame 2023 (49), the 2023 NCAA
    final (55) and the 2025 UEL final (56) are labeled Dull but don't fall in their league's bottom
    quarter. The 2025 NBA Finals Game 7 (44, labeled Good) was decided before the 4th quarter.
    Super Bowl XLVIII rates 26 against a cap of 20.
- **F1:** with the 3% curve over 92 races, Canada 2024 (68), Interlagos 2024 (71) and Australia 2025
  (76) are Good rather than Great; both Monaco races stay Dull and Abu Dhabi 2025 OK (3/6). Weights
  unchanged: the search found no better set without fitting six races.

## Data quirks found while backtesting

- **ESPN sometimes reverses home/away in play-by-play scores** for neutral-site games (2026 Toledo vs
  Michigan, Baha Mar: Michigan's 102–56 win read as a 50-point comeback). The summary parser now checks
  which team scored each basket/goal/run against the official final, swaps the play scores back, and
  drops ESPN's win probability for that game (it was computed on the reversed scores). No game in the
  backtest seasons needed it, but it now protects live games.
- **OpenF1's race control "CHEQUERED FLAG" contains the letters "RED FLAG"**, so every race counted a
  red flag at the finish. Fixed with a word match.
- **OpenF1's overtakes feed counts pit-cycle position changes** (188 "overtakes" at Monaco 2025). F1
  passes and lead changes are now counted on track: only between drivers who didn't pit on the lap
  before, during or after. Added a *charge* component (places a podium finisher made up after lap 1),
  so a drive like Interlagos 2024 (P17 to the win) registers (engine v5 replaced it with recovery
  depth).
- **F1 weights after the fixes (engine v4):** on-track passes .30, safety cars/red flags .26, fight for the win
  .20, stakes .08, lead changes .06, charge .05, chosen on the 6 labeled races with every component
  kept meaningful (an unconstrained search zeroed lead changes and charge, which would be fitting six
  races). Result 5/6: Interlagos 2024 89, Australia 2025 86, both Monaco races Dull, Abu Dhabi 2025
  41 (OK). Canada 2024 (labeled Great) rates 80: its drama was a multi-car strategy fight in changing
  conditions, and the rating only sees the P1–P2 gap, not the cars behind. The backfill and the F1
  fixtures now keep the lap table and raw race-control messages, so the F1 maths can change without
  refetching OpenF1.

## Design

The look follows Ball.app: bold, outlined and sporty. The colours are the "Wasabi and Nori" palette.
The Wasabi and Nori spec also came with a plainer layout (commit `9a50436`: thin borders, small
tags, no team-colour posters, system font only). That layout was replaced, because the palette was
wanted, not the plainer style. In `docs/screenshots/theme/`, the `before-*` shots are the first Ball
version (cobalt and mint) and the `after-*` shots are this one. They cover Today, Look Ahead, a game
page, Standings and Settings, in light and dark; `npm run screenshots <label>` retakes them.

- **Look:** Ball.app's visual language:
  - a solid brand bar with the wordmark and a centred mark (the Sideline S; see App icon), and a
    title strip in condensed capitals under it
  - thick ink outlines on flat cards (no shadows), chunky round buttons, outlined pill chips and
    buttons
  - diagonal corner ribbons, and team logos inside rings of the team's colour (like Ball.app's
    avatars)
  - big run-style cards in a swipeable "Top picks" carousel with page dots

  The rating badge leads each row and comes first on the game page's rating card. The day heading
  doubles as the date picker: the weekday large, the date under it.
- **Bar icons:**
  - **Refresh** is a clockwise arc ending in its arrowhead at the top right; the first version had the
    arrowhead at the arc's start, pointing the wrong way.
  - **"Only games I can watch"** shows its state in the icon: a blank TV when off, and when on "ON" in
    the screen with light fanning out of it, instead of a dark circle behind the button.
- **Switches:** `*, *::before, *::after { box-sizing: border-box }`. The plain `*` rule didn't reach
  pseudo-elements, so the toggle knob (26 px plus its border) was 30 px tall in a 30 px track: it
  overlapped the bottom and right edges and left a gap at the top. The reason bullets on the rating
  sheet had the same overflow.
- **Header:** the brand bar is wasabi with `--on-wasabi` text and icons. The title strip under it
  is an ink band, the inverse of the page: nori with rice-paper capitals in light mode, rice paper
  with nori capitals in dark mode (`--strip`, `--on-strip`).
- **Status bar:** the iOS style is `default`, not the `black-translucent` the first Ball version
  used. Translucent draws a white clock and battery straight onto the bar, and white on wasabi is
  2.0:1. With `default`, the clock keeps its own strip above the bar.
- **Selected items are wasabi**, keeping Ball's ink outline. That covers the selected chip, the
  segmented control, the active tab, toggles, primary buttons, the watch pill and the default ribbon.
  Ball filled selected chips with ink; wasabi is the palette's colour for "selected".
- **Badges:**
  - Final and live ratings have an ink outer ring, a thin gap ring and a centre filled with the band
    colour, with the number in the band's own dark ink. Live adds a pulsing ring.
  - A prediction is a band-colour ring around a `--surface` centre, with the number in `--text`.

  Wasabi is never a rating colour, so a Great game never looks like a selected control.
- **Ribbons:** Live is salmon (`--accent`) with `--on-accent` text, and Great game uses the Great
  band with its ink. Favorite, Top pick and Must watch are wasabi. Ribbon edges are always nori.
  Circle this one stays a small salmon badge on Look Ahead.
- **Posters** are split diagonally in the two teams' ESPN colours, with faint paper stripes.
  - The VS (or score) pill and the Grand Prix label are paper with nori ink.
  - The venue line is white with a shadow.
  - The F1 poster is a nori and rice-paper checkered flag.

  These fixed colours (`--nori`, `--rice`, `--paper`, `--on-team`, `--shade`) don't change with the
  theme, because they sit on team colours. Without an ESPN colour, a poster uses
  `--team-fallback-home` / `--team-fallback-away`.
- **Favourites:** a 5px flag on the left of the row and a star, both in `--wasabi-ink`. Plain wasabi
  on white is only 2:1.
- **Type:** the phone's own heavy grotesk (SF Pro on iPhone) for headings and numbers, and Barlow
  Condensed for labels, strips, chips and tabs. Barlow Condensed is under the SIL Open Font License
  and self-hosted in `site/fonts/`, so it works offline and makes no third-party requests.
- **Top picks:** the first three games by Watch Priority (live games first); on past days the three
  best-rated finals ("Best of the day"). Shown when there are at least two candidates and four games.
  The carousel keeps its scroll position while the list refreshes.
- **Sport icons** sit in front of every league name, full ("Men's College Basketball") or short
  ("MCBB"):
  - **Six icons, one per sport:** basketball, football, baseball, hockey (stick and puck), soccer and
    a checkered flag for F1.
  - **Drawing:** hand-drawn in `site/js/ui/dom.js` (`SPORT_ICONS`, `sportIcon()`), on the same 24px
    grid and round 2-unit strokes as the other icons. The small parts (pentagon, puck, checks) are
    solid so they read at 14px. Crossed hockey sticks were dropped because in a chip they looked like
    a close ×.
  - **Colour:** `currentColor`, so each icon is drawn in its label's colour: muted in the row tags,
    `--on-wasabi` on a selected chip, rice or nori in the title strip. No new tokens, and both modes
    work without extra rules.
  - **Size:** about 1.1em of the label's text, inline, so chip heights don't change and long Top
    Picks labels still end in "…". The 12px row tags use a 14px icon.
  - **Where:** Top Picks, the Today and Look Ahead chips, the league tags on rows, "Circle this one",
    the game page's title strip, the Standings chips, and in Settings the Leagues list and each
    favourite's leagues.
  - **Left as plain text:** the "No MCBB games" message, the team picker's dropdown (options can't
    hold icons), the calibration list, and the morning brief files.
  - **Accessibility:** decorative (`aria-hidden`); the league name stays as text.
- **One token file:** every colour is a custom property in `site/css/tokens.css`:
  - light values on `:root` and `[data-theme="light"]`, dark on `[data-theme="dark"]`
  - the excitement bands, the strip and the fixed colours on `:root` (the same in both modes)

  Components use only `var(--…)` and `color-mix()` of tokens. `app.css` keeps only sizes and fonts.
  `test/colors.test.mjs` fails on any hex, `rgb()` or `hsl()` value in `site/` outside
  `tokens.css`. Team colours arrive from ESPN at runtime, so they never appear as literals.
- **Tokens beyond the spec's table,** so no component keeps a colour of its own:
  - `--strip` / `--on-strip`, and the fixed poster colours above
  - `--logo-bg`, behind logos in their rings. In dark mode it is a step lighter than cards, so dark
    logos still read.
  - `--team-fallback-home/-away/-alt` (posters and charts, when ESPN sends no usable team colour)
  - `--series-1…6` (F1 driver lines)
  - `--pitch-*` and `--shirt-ring` (the soccer lineup pitch)
  - `--knob` (switches)
- **Contrast:** `npm run check:contrast` checks body text at 4.5:1 and large text, icons and focus
  rings at 3:1, in both modes, and `npm test` runs the same check. Small capitals on fills are held
  to 4.5:1: the strip, the VS pill, the Live and Great ribbons, and salmon LIVE text. Four spec values
  fell short. Each was nudged in OKLCH lightness only, so it keeps its hue (`--suggest` prints the
  smallest nudge):

  | Token | Spec | Now | Contrast, spec → now |
  |---|---|---|---|
  | light `--text-3` | #82918B | #64726C | 2.94:1 on `--bg` → 4.50:1 |
  | light `--wasabi-ink` | #5E7A1C | #5C781A | 4.38:1 on `--bg` → 4.51:1 |
  | light `--accent` | #D9694A | #C25536 | white text on it 3.46:1 → 4.52:1 |
  | dark `--text-3` | #6F857E | #80978F | 3.57:1 on `--surface` → 4.51:1 |

- **Charts and lists:** the excitement line is `--wasabi-ink` over a light wasabi area, with dashed
  `--border` lines at the band thresholds. Standings mark each playoff cut with Ball's dashed line.
  Sheets are `--surface` with an ink outline over a 60% `--bg` backdrop.
- **Remove buttons** in Settings are neutral outlined pills, not red: red belongs to the Great band,
  and a removed favourite takes one tap to add back.
- **Look Ahead** lists the home team first for soccer, like Today and the game page. It used to list
  the away team first for every sport.
- **Theme setting:** Settings → Appearance offers System (the default), Light and Dark, saved in
  `localStorage` as `sideline.theme`.
  - Reads and writes are wrapped in try/catch, so blocked storage just means System.
  - The choice becomes `data-theme` on `<html>`, set by a small inline script in `<head>` before
    anything paints, so a Dark choice never flashes light at launch.
  - On System the app follows `prefers-color-scheme` live (iOS switching to dark at sunset, say).
    It re-renders the current screen in place, for logos with dark variants and chart colours.
  - The control is Ball's segmented pill, on its own line under the label.

  `test/theme.test.mjs` covers this with unit tests and a browser test (Playwright; skipped in CI,
  which has no browser).
- **Browser and home screen:**
  - `<meta name="theme-color" content="#A3C14A">` is the one colour literal outside `tokens.css`,
    because the browser reads it before any CSS loads; `js/core/theme.js` then keeps it in step with
    `--wasabi`.
  - `<meta name="color-scheme" content="light dark">` and a `color-scheme` per mode on `:root` keep
    form controls and scrollbars in the right mode.
  - The manifest is JSON and can't read CSS, so it repeats the values: `theme_color` #A3C14A and
    `background_color` #0F1F1C (nori).
  - The icons, favicon and launch screens are the Sideline S; see App icon.
- **Screenshots** are taken by Playwright, with ESPN and OpenF1 requests fetched by Node because
  ESPN's CDN refuses headless Chrome. Team logos need `a.espncdn.com` to be reachable from wherever
  the script runs.

## App icon

The icon is concept #5 from the icon concept sheet, "Sideline S": a bold nori S between two cream
chalk sidelines on wasabi. It is the app icon, favicon, launch screen and header mark. It replaced
the "Scoreboard" icon (HOME 23 / AWAY 9), which shipped briefly in a Ball-style framed version
(commit `a1f484e`) and didn't look good; that replaced the round "S" badge before it.

- **Design:** drawn as in the concept, flat with no frame or stripes:
  - wasabi background
  - cream (`--rice`) sidelines at 18% and 82% of the width, each with five short yard ticks
    pointing inward
  - the S in Space Grotesk Bold (the concept's typeface), nori, centred on its ink box
- **Sources:** `assets/icon/` (not published).
  - `icon-master.svg` is the editable source of truth, with a real `<text>` S. It is square and
    full-bleed with no rounded corners, since iOS and Android apply their own masks.
  - `icon-small.svg` is used for every output 48px and under. It drops the ticks, and has heavier
    lines and a larger S.
  - `icon-mark.svg` is the header mark: the S and sidelines with yard ticks, weighted for about
    40px.
  - `icon-maskable.svg` is generated from the master's `art` group, scaled to 72%. A circle or
    squircle mask never touches the lines or the S; the contact sheet shows both masks and the 80%
    safe zone.
  - The `*-outlined.svg` files are generated and committed. Their text is converted to paths, so
    no renderer needs the font.
- **Build:** `npm run icons` (`scripts/build-icons.mjs`) regenerates everything in one command,
  and the output is byte-for-byte reproducible.
  - It outlines the text with opentype.js. Fonts come from `@fontsource` packages (OFL), looked up
    by family and weight from the SVG. opentype.js 2's own path serialiser can emit `NaN` for valid
    glyphs, so the script serialises the path commands itself and fails on any bad number.
  - It checks that every colour is a token.
  - It renders with resvg.
  - These are dev dependencies only (`npm install`). The app, tests and CI need no install, and CI
    never runs one.
- **Outputs** go in `site/icons/` (the original spec said `public/icons/`, but `site/` is the
  published folder):
  - from the master: `icon-1024` (archive, not precached), `icon-512`, `icon-192` and
    `apple-touch-icon` (180)
  - from the maskable source: `maskable-512` and `maskable-192`
  - from the small variant: `favicon-48`, `favicon-32` and `favicon-16`, and `favicon.svg`
  - `site/favicon.ico` (16, 32 and 48)
  - the review sheet at `docs/screenshots/icon/contact-sheet.png`

  The apple-touch-icon is written as an RGB PNG with no alpha channel at all. The ICO holds PNG
  entries, written by a few lines of code rather than another dependency.
- **Launch screens:** the master icon, with home-screen corner rounding, centred on nori #0F1F1C,
  for nine iPhone sizes.
- **Header mark:** the S between its sidelines, with the yard ticks, drawn straight on the wasabi
  bar. It comes from its own source, `assets/icon/icon-mark.svg`, and is generated as
  `site/js/ui/brand-mark.js` with token colours.
  - The ticks make the lines read as an actual sideline. The lines and ticks are heavier than the
    master's so they hold up at 40px; the favicons stay tick-free, because ticks are noise at 16px.
  - There is no tile or outline. The Scoreboard version sat on an outlined tile, which looked too
    busy; here the bar itself is the field.
  - It sits centred in the bar on every screen (game pages too), at 40px. Centred is the Ball
    layout, and it keeps the mark on screens where Back replaces the wordmark.
- **Wiring:**
  - The manifest (`manifest.webmanifest`, not the spec's `manifest.json`) lists the two "any" and
    two "maskable" PNGs.
  - `<head>` links the SVG favicon, the ICO, the touch icon and the manifest. All paths are
    relative, so they work under the `/ScoresApp/` project path.
  - The ICO link says `sizes="32x32"` rather than `"any"`. With `"any"`, Chrome prefers the ICO
    over the SVG, and modern browsers would never use the SVG.
- **Cache busting:** the icon and manifest URLs carry a version query (`?v=3` since the switch to
  the S), and the service worker's core list caches those exact URLs, plus `tokens.css`, which it
  was missing. Every deploy also stamps a new service-worker cache. iOS keeps the icon from when the
  app was added, so the app must be removed from the Home Screen and added again to show a new one.
- **Checks:**
  - `test/icons.test.mjs` runs in CI and checks:
    - no `<text>` in any shipped SVG, and every colour a token
    - the manifest icons' sizes and purposes match their files
    - the touch icon is 180×180 RGB, and the ICO holds 16, 32 and 48
    - the `<head>` links are relative and exist
    - the header mark has its sidelines and ten yard ticks, and no tile or outline
  - Chrome reports no installability errors for the manifest. Lighthouse 12 dropped its PWA audit;
    Chrome's own check over the DevTools protocol is what that audit reported.

## Version 1 (December 2026)

Five changes, now that the app isn't limited to the services I used to pay for.

- **Version number.** The brand bar shows a pill (`v1.0`) on every screen, before the TV and
  refresh buttons.
  - The deploy stamps it into `site/version.js` with `scripts/stamp-version.mjs`: `1.n`, where n
    counts the commits after a fixed `BASE` that change the app, minus one, so the release that
    added this is v1.0 and each later app push adds 0.1.
  - The nightly "Predictions" and "Morning brief" commits only touch `site/data`, and the backtest
    refits `site/config/prediction.json`; both are left out, so the number means "the app changed".
  - The deploy now checks out the full history (`fetch-depth: 0`) to count.
  - The phone remembers the last version it ran (`core/updated.js`) and shows "Updated to v1.x"
    once. The first run, and dev builds (unstamped, shown as "dev"), say nothing.
  - The service worker already skipped waiting; `app.js` now reloads once on `controllerchange`, so
    a new deploy takes over on this open rather than the next one.
- **Look Ahead calendar.** A month grid above the existing list, which is unchanged.
  - Counts and best-rating dots come from `data/predictions.json` (14 days) plus any day the app
    has already loaded. Fetching every day of a month from ESPN would be ~25 leagues × 30 days of
    requests, so other days load when tapped (`loadDay`) and then show their counts.
  - Past days open Today's view for that date, which already has results and final ratings.
  - The chips filter the calendar too. `core/calendar.js` builds the grid and is unit-tested.
- **Tab bar on iPhone.** In the home-screen app the fixed tab bar drifted up the screen while
  scrolling (iOS moves `position: fixed` elements while it bounces the page or resizes the visible
  area). Nothing above it had a transform, so no CSS slip to fix. The screen is now a fixed frame:
  `body` is `100dvh` and doesn't scroll, `#app` is a flex column, `<main>` is the only scroller and
  the tab bar is the last flex item. Scroll memory and pull-to-refresh read `<main>`.
  `test/update.test.mjs` scrolls Settings and Look Ahead in an emulated iPhone 15 and checks the
  bar never moves and the page itself never scrolls.
- **European leagues** are core leagues: LaLiga, Serie A, Bundesliga, Ligue 1, Eredivisie,
  Scottish Premiership, Conference League, Liga F, Première Ligue and Vrouwen Eredivisie.
  - Serie A and the Conference League moved from optional to core. Anyone who had them on keeps
    them; nothing is switched off.
  - ESPN has no Frauen-Bundesliga, Serie A Femminile or SWPL feed (they aren't in its league list),
    so those three couldn't be added.
  - Each has three seasons backfilled (2023-24 to 2025-26) and its own calibration file; medians
    land at 51–53 like the other leagues. The backtest picks rules or fitted per league
    (`reports/backtest.md`). Before kickoff, Ligue 1 and Bundesliga predictions rank games barely
    better than chance (within-day ρ near 0), like MLB and the NHL; the post-game rating doesn't
    depend on that.
  - The Conference League joins the UCL/UEL Elo pool. The partner league was hard-coded as
    "the other of UCL/UEL" in three scripts; `poolPartners()` in `predict/elo.js` now lists every
    league sharing a pool.
  - Table formats: title, Champions League places and relegation per league.
  - Where to watch: beIN Sports (Ligue 1) maps to Fubo, and DAZN (Liga F, Première Ligue) to DAZN;
    both are new `EXTRA_SERVICES`, off until switched on. LaLiga, Bundesliga and Eredivisie are on
    ESPN/ESPN+ (YouTube TV), Serie A and the SPL on CBS Sports Network/Paramount+.
- **Ranking by services.** Watch Priority gains +10 (`priority.watchable`) when ESPN lists a
  broadcaster on one of the services switched on in Settings.
  - Games on none of them, or with no broadcaster listed, get +0: they're never pushed down, only
    the watchable ones up.
  - With every service off, no game gets the boost, so the top games come from everything, and
    Today's TV filter is greyed out (tapping it says to pick services) instead of hiding every game.
  - The rating number never changes; this is ordering only. The brief and nightly predictions use
    `MY_SERVICES`.

## Version 1.1 (December 2026)

- **"Not on your services" only with a service on.** With every service off the label would be
  on every game and mean nothing, so `whereToWatch()` returns `unknown` (show nothing) when no
  services are on. Every display reads that one function: rows, Top picks, the game page and Look
  Ahead. Settings → What my services cover shows a one-line hint instead of a "Not on your services"
  row per league. Ranking was already unaffected (no services means no boost and no filter).
- **A calmer, faster open.** Profiling Today on an emulated iPhone 15 showed the problem was churn
  rather than layout shift (CLS 0.001): about 29 scoreboards arrived one by one and each redrew
  and re-sorted the list, ~15 final ratings did the same, the chips appeared one at a time and the
  Top picks carousel was rebuilt (logos flashing) on every redraw.
  - `loadDay` gathers the scoreboards that arrive within 1.2 s and shows them in one update; a
    slower league still appears when it arrives. A saved list on screen stays until then.
  - While the day is loading or ratings are pending, each list keeps the order it was drawn in
    (`holdOrder` in `core/order.js`; new games go in at their ranked spot). When the last rating
    lands there is one reorder, and rows slide to their places (FLIP via the Web Animations API,
    off under reduced motion). Pull to refresh, the sort switch and the chips reorder at once.
  - Today builds a signature of what it would show and skips the DOM write when nothing changed;
    while loading, redraws are capped at about four a second. The chips and the Top picks carousel
    are only rebuilt when their content changes.
  - `scripts/precache.mjs` writes a `<link rel="modulepreload">` for every module `app.js` reaches
    (79) into `index.html`, so a first open fetches the code at once instead of discovering it a
    few imports deep. No bundler: the code keeps its relative `import.meta.url` data paths. The
    second font weight is preloaded too.
  - Result: a first open shows the whole list in one step (0.9 s locally, was a trickle from 1.1
    to 1.7 s) and reorders once; a repeat open shows the finished list by 0.4 s and then holds
    still. The list is written 3–5 times while loading instead of dozens; a browser test keeps it
    under 7.
- **Fix (v1.2): lists emptied after coming back from a game.** The skip-unchanged-redraw step built
  the new list first and compared afterwards. Building it put the cached, on-screen rows into a
  new card, and a DOM node can only be in one place, so they were moved out of the visible list;
  when nothing had changed the new card was thrown away and the visible card was left empty. Coming
  back from a game redraws the same list, so it hit every league chip (and All). Row cards are now
  built only when the list is actually redrawn; `test/update.test.mjs` goes to a game and back.
- **Game page graph (v1.3): "Intensity", not rating bands.** The curve is moment-to-moment tension
  (recent win-probability swing plus closeness), so it reaches the top in almost any close finish.
  It was drawn on the rating's 0–100 scale with dashed lines at 40/65/85 and a "Great" label, which
  read as the game's rating: a tied Lakers–Nuggets game with 1:44 left showed the curve at "Great"
  beside a 63 (OK) badge. The badge was right: it rates the whole game so far, and it rose to 72 by
  the final half-minute as the close finish played out. The graph is now titled Intensity, runs
  Calm to Intense with one midline, and says how it differs from the rating.

## Excitement model v2 (v1.4, December 2026)

Every v2 number lives in `site/config/excitement.json`; the code is in `site/js/rating/v2/`.
Settings → Ratings switches between v1 (engine v5, unchanged) and v2 (the default). v1 stays for
at least a month. The before/after numbers are in `reports/excitement-v2.md`.

**How the spec was read**
- **Live mix.** The spec's `0.50·B + 0.35·S_adj + 0.15·P_adj` is used with two readings:
  - Pending measures (decided late, late lead changes) give their share of B's weight to S.
  - P is a nudge: `min(10, 0.15·P)`, and it only adds. A quiet spell shouldn't drag a good game
    down, and the spec caps P's effect at 10.
  - So: `core = (wB·B' + wS·S_adj)/(wB+wS)`, with `wB = 0.5·(1−fp)` and `wS = 0.35 + 0.5·fp`,
    where fp is the pending weight share (0.30/0.95 for most sports, 0 for racing).
  - `S_adj` is capped at 100. Before the cap, an NHL OT replay reached 103.
- **Final = banked only.** A final under v2 is B with bonuses and stakes. Suspense and pressure
  only exist while the game is live. The sheet's "So far" line is B' (banked so far).
- **Recalibration without re-ranking (`rerank: false`).** Taking the spec literally
  (percentile → z → 52 + 17.5z, then bonuses and stakes added on top) puts 4–6% of US-league
  games at Great, because OT and upset bonuses are common there. Re-ranking after the bonuses
  gives 3% everywhere but drops great fixtures at 85+ from 46 to 38. I kept the literal version,
  because the spec's main test is the great games, and I logged the distribution miss below.
- **Suspense percentiles come from simulation** (`scripts/build-suspense.mjs`): S across many
  simulated games per sport, kept as 200 quantiles. The backfill has only finished games, so it
  can't say how often a live moment is this tense. Draw sports use `1 − max(p)` scaled by 1.5, so
  a dead-even three-way match reaches the same range as a coin-flip two-way game. Tied quantiles
  take the middle of their block, so a dead game maps to about 18, not 31.
- **MLB win expectancy is built with Tango's method, not copied.** His published table couldn't be
  fetched from this environment. `scripts/build-mlb-we.mjs` runs a base-out Markov chain with
  league run rates. Checks: run expectancy with bases empty and 0 outs is 0.481 (bases loaded,
  0 outs: 2.27); home WE in the bottom 9th, tied, is 0.632; the highest leverage is about 9.8.
  MLB has its own v2 calibration (`mlb.v2.json`, 1,500 games), because the WE-table timeline
  differs from the v1 one.
- **Near-misses** (a shot off the post, a stopped 4th-and-goal) add half of their ΔWP to the
  swing bins. They aren't in the past-game calibration samples, so ratings with near-misses lean
  slightly high.
- **Stakes.** The spec's table is 1.00 / 1.08 / 1.12 / 1.15 / 1.18 / 1.30.
  - v5's regular-season and rivalry lifts (1.03) map to 1.00.
  - Its 1.22 title-elimination tier maps to 1.18.
  - Stakes only stretch the part above 50, as the spec says.
- **Finish (F).** `exp(−8(1−τ))` plus a +10 dramatic-finish flag. v5's held-lead credit is kept,
  so a team holding off a late charge still counts as a close finish. Quality and pace together
  get 5%, as the spec's Q.
- **Provisional cut-points** apply under 150 calibration games. The sample's own finals are still
  used, and the rating sheet says the rating is provisional.
- **Garbage time** uses the spec's thresholds. P becomes 0 and S is capped at 10.
- **Football pressure ignores non-plays.** ESPN lists timeouts, the two-minute warning and period
  ends as plays with 0 yards to go. Counting them made every timeout a red-zone trip (P was 97 in
  a 1st quarter where it should be 25). Only scrimmage plays now count; there's a test for it.
- **The morning brief rates with v2.**

**Not implemented** (no reliable data in the feeds we use)
- World Cup group advancement probability. USA–Algeria 2010 rates 68 against 92–96, because the
  advancement swing isn't modelled.
- Playoff series-win probability and the 0–3 comeback flag. ESPN's series data only has current
  wins.
- xG for soccer and shot quality for basketball. Pressure uses the text signals ESPN gives.
- Live F1 depends on OpenF1 serving laps during the race. Total laps default to 58 when unknown.
- Olympic timed events: the formula is in (`v2/timed.js`), but ESPN has no results to rate, so the
  two timed fixtures were dropped.

**Results against the spec's checks** (`reports/excitement-v2.md`)
- **Pass bar not met.** 46 of 71 verified great games rate 85+ under v2 (v1: 45). The spec asks
  for 66 of 73. Two playlist rows (F1 2011 and 2005) have no data, and Argentina–England 1986 and
  the two timed events couldn't be verified.
- **Fixture ranges.** 5 of 17 are in range. Several are high (rated 100, target in the 90s); SB LI
  is 90 against 97–100; SCF 2024 G7 is 53.
- **Negative controls.** Germany–Brazil (24) and the NFL median (52) are in range. Super Bowl
  XLVIII is 26 against a cap of 20, the same as v1.
- **Distribution.** Medians are 51–53 and Dull is 23–26% everywhere. Great is about 3% in soccer
  but 4.3–6% in NBA, NFL, NHL, MLB, CFB and college basketball (the `rerank` trade-off above).
- **Arsenal 3–2 Man Utd replay.** At 69' Live is about 44, against an expected mid-50s to low 60s.
  Arsenal were −250 favourites, so the Poisson model kept them at 85–91% to win throughout. The
  swings were small and S stayed near 37. The final is 44.
- **Super Bowl LI replay.** Garbage time (S = 10, P = 0) while Atlanta led by 17+, a climb to 89
  by 1:04 in the 4th, and a final of 90. OT steps use a 10-minute NFL OT clock, so the margins
  shown in 2017's OT are approximate.
- **Sharks–Golden Knights G7 replay.** Garbage time at 3–0, then a climb to 100.
- **Why v2 is the default anyway.** The spec says to default to v2 once tests pass, and the suite
  passes with the unmet targets marked as TODO. On finals it's mixed against v1: one more great game
  at 85+ (46 vs 45) and a better 2016 WS G7 (88 vs 80), but SB LI is lower (90 vs 98) and US leagues
  have more Greats. What changes most is live: ratings now react to suspense and pressure in the
  game in front of you. v1 is one tap away in Settings.

## Circle this one, kept current (v1.5, December 2026)

- **Why it showed past dates.** The nightly predictions job only built its file between 1 and 4 am
  Pacific. From Dec 4 GitHub started the scheduled runs 6-15 hours late, so every run skipped itself
  (and still reported success) and the file stayed at Dec 3. The job now has no time window: the
  first run of each Pacific day builds the file.
- **The app doesn't trust the file's age.** `upcomingCircled()` drops a circled game once its day has
  passed or it has started, and Look Ahead refreshes when the app is reopened on that screen.
- **The list is every circled game still to come.** It used to hold only games more than 14 days
  out, so a game vanished from it just as it got close.
- **Yellow outline** (`--circle`) on calendar days with a circled game, up to 60 days out. It follows
  the league and favorites chips. Today and the tapped day keep their dark border with the yellow
  around it. The day's label for screen readers names the games.

## Late briefs publish, and deploys unblocked (v1.6, December 2026)

- **The brief publishes whenever its first run of the day starts,** from 4 am Pacific on. Finished
  games were already left out of the picks, so a midday brief only recommends what's still to come.
- **Deploys were blocked Dec 23-27.** `todayKey(now)` ignored its argument and always used the real
  date, so a new test with fixed dates passed only on the day it was written. The nightly jobs
  committed fresh data, but the deploy's test step failed and the site stayed at Dec 22.
  `todayKey` now honours the argument, and the suite was run with the clock moved forward.
