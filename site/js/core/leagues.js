// League registry: one entry per league the app covers.
// `espn` is the ESPN sport/league slug used by the adapters.
// Timing fields describe regulation so the rating engine can normalise game length.

export const LEAGUES = [
  {
    key: 'nfl', name: 'NFL', short: 'NFL', sport: 'football', espn: 'football/nfl',
    periods: 4, periodMinutes: 15, otMinutes: 10, periodLabel: 'Q', oneScore: 8,
  },
  {
    key: 'cfb', name: 'College Football', short: 'CFB', sport: 'football', espn: 'football/college-football',
    periods: 4, periodMinutes: 15, otMinutes: 15, periodLabel: 'Q', oneScore: 8, college: true,
    // ESPN "groups" id for all FBS games.
    allGamesGroup: 80,
  },
  {
    key: 'nba', name: 'NBA', short: 'NBA', sport: 'basketball', espn: 'basketball/nba',
    periods: 4, periodMinutes: 12, otMinutes: 5, periodLabel: 'Q', oneScore: 3,
  },
  {
    // May to October. 40-minute games (4 x 10), 5-minute overtime.
    key: 'wnba', name: 'WNBA', short: 'WNBA', sport: 'basketball', espn: 'basketball/wnba',
    periods: 4, periodMinutes: 10, otMinutes: 5, periodLabel: 'Q', oneScore: 3,
  },
  {
    key: 'mcbb', name: "Men's College Basketball", short: 'MCBB', sport: 'basketball',
    espn: 'basketball/mens-college-basketball',
    periods: 2, periodMinutes: 20, otMinutes: 5, periodLabel: 'H', oneScore: 3, college: true,
    allGamesGroup: 50, tournamentGroup: 100,
  },
  {
    key: 'wcbb', name: "Women's College Basketball", short: 'WCBB', sport: 'basketball',
    espn: 'basketball/womens-college-basketball',
    periods: 4, periodMinutes: 10, otMinutes: 5, periodLabel: 'Q', oneScore: 3, college: true,
    allGamesGroup: 50, tournamentGroup: 100,
  },
  {
    key: 'mlb', name: 'MLB', short: 'MLB', sport: 'baseball', espn: 'baseball/mlb',
    periods: 9, periodLabel: 'Inn', oneScore: 2,
  },
  {
    key: 'nhl', name: 'NHL', short: 'NHL', sport: 'hockey', espn: 'hockey/nhl',
    periods: 3, periodMinutes: 20, otMinutes: 5, periodLabel: 'P', oneScore: 1,
  },
  {
    key: 'epl', name: 'Premier League', short: 'EPL', sport: 'soccer', espn: 'soccer/eng.1',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  {
    key: 'ucl', name: 'Champions League', short: 'UCL', sport: 'soccer', espn: 'soccer/uefa.champions',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1, knockouts: true,
  },
  {
    key: 'uel', name: 'Europa League', short: 'UEL', sport: 'soccer', espn: 'soccer/uefa.europa',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1, knockouts: true,
  },
  {
    key: 'mls', name: 'MLS', short: 'MLS', sport: 'soccer', espn: 'soccer/usa.1',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  {
    key: 'nwsl', name: 'NWSL', short: 'NWSL', sport: 'soccer', espn: 'soccer/usa.nwsl',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  {
    key: 'wsl', name: "Women's Super League", short: 'WSL', sport: 'soccer', espn: 'soccer/eng.w.1',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  // European leagues (Dec 2026): rated, predicted and calibrated like the Premier League.
  {
    key: 'laliga', name: 'LaLiga', short: 'LIGA', sport: 'soccer', espn: 'soccer/esp.1',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  {
    key: 'seriea', name: 'Serie A', short: 'Serie A', sport: 'soccer', espn: 'soccer/ita.1',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  {
    key: 'bundesliga', name: 'Bundesliga', short: 'BUN', sport: 'soccer', espn: 'soccer/ger.1',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  {
    key: 'ligue1', name: 'Ligue 1', short: 'L1', sport: 'soccer', espn: 'soccer/fra.1',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  {
    key: 'eredivisie', name: 'Eredivisie', short: 'ERE', sport: 'soccer', espn: 'soccer/ned.1',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  {
    key: 'spl', name: 'Scottish Premiership', short: 'SPL', sport: 'soccer', espn: 'soccer/sco.1',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  {
    key: 'uecl', name: 'Conference League', short: 'UECL', sport: 'soccer', espn: 'soccer/uefa.europa.conf',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1, knockouts: true,
  },
  // Women's top flights ESPN covers (it has no Frauen-Bundesliga, Serie A Femminile or SWPL feed).
  {
    key: 'ligaf', name: 'Liga F', short: 'LIGA F', sport: 'soccer', espn: 'soccer/esp.w.1',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  {
    key: 'premiereligue', name: 'Première Ligue', short: 'PL F', sport: 'soccer', espn: 'soccer/fra.w.1',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  {
    key: 'vrouwen', name: 'Vrouwen Eredivisie', short: 'ERE V', sport: 'soccer', espn: 'soccer/ned.w.1',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1,
  },
  {
    key: 'f1', name: 'Formula 1', short: 'F1', sport: 'racing', espn: 'racing/f1',
  },

  // ---- Optional leagues: off until switched on in Settings → Optional leagues. ----
  // They never reach the morning brief unless config/prediction.json brief.includeOptional is on.
  {
    key: 'uwcl', name: "Women's Champions League", short: 'UWCL', sport: 'soccer', espn: 'soccer/uefa.wchampions', optional: true,
    note: 'Soccer model · Paramount+',
    periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1, knockouts: true,
  },
  {
    // ESPN has only the finishing order (no lead changes, cautions or margin), so: schedule + results.
    key: 'nascar', name: 'NASCAR Cup Series', short: 'NASCAR', sport: 'racing', espn: 'racing/nascar-premier', optional: true,
    scheduleOnly: true, standings: false, noGamePage: true, note: 'Schedule and results, not rated: ESPN has no lap data',
  },
  {
    // The four Grand Slams, singles. ESPN's ATP feed carries both singles draws at the majors.
    key: 'tennis', name: 'Tennis Grand Slams', short: 'Tennis', sport: 'tennis', espn: 'tennis/atp', optional: true,
    standings: false, noGamePage: true, note: 'Grand Slams, singles · rated on sets and tiebreaks',
  },
  {
    key: 'ufc', name: 'UFC', short: 'UFC', sport: 'mma', espn: 'mma/ufc', optional: true,
    scheduleOnly: true, standings: false, noGamePage: true, note: 'Schedule only · Paramount+',
  },
];

/** The leagues that are always available (switch one off in Settings → Leagues). */
export const CORE_LEAGUES = LEAGUES.filter((l) => !l.optional);
/** Leagues the user switches on in Settings → Optional leagues (all off by default). */
export const OPTIONAL_LEAGUES = LEAGUES.filter((l) => l.optional);

/**
 * Test-only leagues: never shown in the app. The rating fixtures include World Cup, Women's World
 * Cup and Olympic games from "what makes a game Great"; they are rated with the standard soccer /
 * hockey settings and borrow a core league's calibration (`calibrateAs`).
 */
const soccerTest = { sport: 'soccer', periods: 2, periodMinutes: 45, otMinutes: 15, oneScore: 1, knockouts: true, testOnly: true };
const hockeyTest = { sport: 'hockey', periods: 3, periodMinutes: 20, otMinutes: 20, periodLabel: 'P', oneScore: 1, testOnly: true, calibrateAs: 'nhl' };
export const TEST_LEAGUES = [
  { key: 'wc', name: 'FIFA World Cup', short: 'WC', espn: 'soccer/fifa.world', calibrateAs: 'ucl', ...soccerTest },
  { key: 'wwc', name: "FIFA Women's World Cup", short: 'WWC', espn: 'soccer/fifa.wwc', calibrateAs: 'nwsl', ...soccerTest },
  { key: 'olysoc', name: 'Olympic men\'s soccer', short: 'OLY', espn: 'soccer/fifa.olympics', calibrateAs: 'ucl', ...soccerTest },
  { key: 'olywsoc', name: 'Olympic women\'s soccer', short: 'OLYW', espn: 'soccer/fifa.w.olympics', calibrateAs: 'nwsl', ...soccerTest },
  { key: 'olyhockey', name: 'Olympic men\'s hockey', short: 'OLYH', espn: 'hockey/olympics-mens-ice-hockey', ...hockeyTest },
  { key: 'olywhockey', name: 'Olympic women\'s hockey', short: 'OLYWH', espn: 'hockey/olympics-womens-ice-hockey', ...hockeyTest },
];

export const LEAGUE_BY_KEY = Object.fromEntries([...LEAGUES, ...TEST_LEAGUES].map((l) => [l.key, l]));

export function league(key) {
  const l = LEAGUE_BY_KEY[key];
  if (!l) throw new Error(`Unknown league: ${key}`);
  return l;
}

/** Regulation length in minutes (soccer 90, NBA 48, ...). Baseball uses innings, so null. */
export function regulationMinutes(l) {
  return l.periodMinutes ? l.periods * l.periodMinutes : null;
}
