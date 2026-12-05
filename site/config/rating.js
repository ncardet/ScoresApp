// Excitement rating: weights, thresholds and per-sport constants. Tune here.
//
// How a rating is made (details in README "Excitement rating"):
//   1. Each component is measured on the game and normalised to 0..1.
//   2. The weighted average of components is the game's raw score.
//   3. The raw score is placed as a percentile among past games of the same league
//      (site/data/calibration/<league>.json), then mapped to 0..100 with `curve`.
// Changing weights is safe: calibration files store raw component values and the
// distribution is recomputed in the browser with the current weights.

export default {
  // Bump when the maths changes, so cached final ratings are recomputed.
  version: 5,

  bands: [
    { min: 85, key: 'great', label: 'Great' },
    { min: 65, key: 'good', label: 'Good' },
    { min: 40, key: 'ok', label: 'OK' },
    { min: 0, key: 'dull', label: 'Dull' },
  ],

  // Engine v5 ("what makes a game Great"): a game is placed as a percentile among past games of
  // its league, turned into a z-score and mapped to 52 + 17.5 z, so the median game is 52, the
  // 77th percentile 65, the 25th 40 and the 97th 85 (about 3% of regular-season games are Great).
  // Extra-time, upset and novelty bonuses are then added and stakes multiply the part above 50.
  calibration: { median: 52, sd: 17.5, pMin: 0.002, pMax: 0.998 },

  // Component weights per sport (each row sums to 1). Every component is 0..1:
  //   swing        late-weighted win-probability volatility (GEI), scaled by the league's 95th pct
  //   maxSwing     the single biggest late swing (or the most surprising one)
  //   comeback     how low the winner's win probability fell (log scale), weighted by when
  //   closeness    share of the final 20% (plus overtime) that was within one score or 30-70%
  //   finish       how late the last lead change or tie came
  //   leadChanges  lead changes (+ half for ties) in the final 20% and overtime
  //   quality/pace team quality and scoring rate: a lift of up to 2 x weight on the rest (x1.10),
  //                so they never rescue a blowout and low scoring never subtracts
  weightsBySport: {
    football: { swing: 0.20, maxSwing: 0.21, comeback: 0.24, closeness: 0.15, finish: 0.19, leadChanges: 0.10, quality: 0.03, pace: 0.02 },
    basketball: { swing: 0.07, maxSwing: 0.21, comeback: 0.27, closeness: 0.14, finish: 0.39, leadChanges: 0.03, quality: 0.03, pace: 0.02 },
    baseball: { swing: 0.04, maxSwing: 0.23, comeback: 0.09, closeness: 0.09, finish: 0.20, leadChanges: 0.08, quality: 0.03, pace: 0.02 },
    hockey: { swing: 0.10, maxSwing: 0.17, comeback: 0.17, closeness: 0.23, finish: 0.19, leadChanges: 0.12, quality: 0.03, pace: 0.02 },
    soccer: { swing: 0.04, maxSwing: 0.20, comeback: 0.15, closeness: 0.17, finish: 0.20, leadChanges: 0.10, quality: 0.03, pace: 0.02 },
  },

  // Late weighting w(t) = e^(k t), normalised to a mean of 1 over regulation (overtime = w(1)).
  // k = 2.5 makes a swing in the final tenth count ~10x one in the opening minutes.
  lateK: { football: 2.7, basketball: 2.5, baseball: 2.0, soccer: 3.0, hockey: 3.0 },
  maxSwing: { full: 0.56, power: 0.7, minForSurprise: 0.15, surpriseBits: 5 },
  comeback: { floor: 0.005, lateBase: 0.8 },
  // finish: F = exp(-decay (1 - tau)) (+flag for a walk-off / buzzer / stoppage-time winner).
  // tau = later of the last lead change or tie and the last time the winner's win probability
  // was below wpLock (one of 0.7 .. 0.95): a held lead that was still in doubt.
  finish: { decay: 6, flag: 0.1, wpLock: 0.9, heldCredit: 1 },
  lateLeadChanges: { rate: 0.6, tie: 0.5 },
  soccerCloseTrust: 0.35,      // soccer: "within a goal" is the norm, so late closeness counts this much

  // Bonuses in rating points, added after calibration.
  overtime: {
    // Share of games that go past regulation; bonus = min(cap, 2.5 ln(1 / p)).
    rate: { nfl: 0.06, cfb: 0.07, nba: 0.06, wnba: 0.06, mcbb: 0.06, wcbb: 0.06, mlb: 0.09, nhl: 0.23 },
    perLn: 2.5,
    cap: 10,
    extraInning: 1, extraInningCap: 4,       // per inning past the 10th
    hockeyPlayoff: 6, hockeyExtraOt: 2,      // sudden death, no shootout
    soccerExtraTime: 6, penalties: 4,
    suddenDeathRound: 1, suddenDeathCap: 4,  // penalty / shootout rounds past the regulation five (three)
  },
  upset: { max: 8, from: 0.45, span: 0.3 },
  noveltyCap: 8,                              // hat tricks, no-hitters, 40-point games... (points)
  // Stakes multipliers (see stakesTier in js/rating/prior.js).
  stakesTiers: { rivalry: 0.03, playoff: 1.08, elimination: 1.12, semifinal: 1.15, titleSeries: 1.18, titleElimination: 1.22, winnerTakeAll: 1.3 },

  swingResample: 0.005,       // sample win probability every 0.5% of regulation (0 = every play)
  lateWindow: 0.2,            // "late" = final 20% of regulation (plus any overtime)
  closeWp: [0.3, 0.7],        // win probability band that counts as close
  leadChangeLateBoost: 2,     // live projection: a lead change at time t counts 1 + boost * t^2
  maxSwingExtrapolation: 4,   // live: cap on T_reg / T_elapsed while the game is young

  // Novelty flags. Overtime, walk-offs, late winners and comebacks are explained by these flags
  // but scored by the components and bonuses above; the rest add `weight x noveltyCap` points.
  novelty: {
    overtime: 0.45,
    extraOvertime: 0.2,
    extraInnings: 0.4,
    shootout: 0.3,
    penalties: 0.55,
    noHitterLive: 0.8,
    noHitter: 1.0,
    hatTrick: 0.35,
    fortyPoints: 0.3,
    fiftyPoints: 0.5,
    walkOff: 0.55,
    lateWinner: 0.4,
    redCard: 0.18,
    bigComeback: 0.5,
    lateComeback: 0.55,
    tripleDouble: 0.3,
    twentyTwenty: 0.3,
  },
  // Flags that are reasons only (their drama is already in the components and bonuses).
  noveltyExplainOnly: ['overtime', 'extraInnings', 'shootout', 'penalties', 'walkOff', 'lateWinner', 'bigComeback', 'lateComeback', 'noHitterLive'],
  bigComebackPoints: { basketball: 15, football: 17, wnba: 12 },
  lateComebackPoints: { wnba: 7 },
  leagueNovelty: { wnba: ['lateComeback', 'tripleDouble', 'twentyTwenty'] },

  // Live: rating = (1 - a) * predicted + a * in-game, a = progress ^ gamma (progress 0..1).
  // gamma 1.2: in-game evidence weighs ~18% a quarter of the way in, ~43% at half, ~77% at 80%.
  live: { gamma: 1.2 },

  // Pre-game prediction.
  prior: {
    weights: { closeness: 0.42, quality: 0.22, rivalry: 0.1, stakes: 0.18, ranked: 0.08 },
    // Predicted = 50 + spread * (calibrated prior - 50). < 1 because pre-game is less certain.
    spread: 0.85,
    min: 5,
    max: 97,
  },

  // Per-sport model constants.
  sports: {
    basketball: { kind: 'margin' },
    football: { kind: 'margin' },
    // Power play: x2.5 scoring while it lasts; pulled goalie in the final 2 minutes of a one- or
    // two-goal game: the trailing side scores at +100% and the leading side at +200% (empty net).
    hockey: { kind: 'poisson', otHomeEdge: 0.52, ppRate: 2.5, emptyNetMinutes: 2, emptyNetTrail: 1, emptyNetLead: 2 },
    // Red card: x0.7 scoring for the short-handed side; penalties are scored 76% of the time.
    soccer: { kind: 'poisson', redCardRate: 0.7, penaltyConversion: 0.76 },
    baseball: { kind: 'runs' },
  },

  // Per-league constants: margin SD over regulation (margin model), goals/runs per game,
  // shot norms (pace), and default component scales used until calibration exists
  // (scale = roughly the 95th percentile of the raw component).
  leagues: {
    nfl: { sigma: 13.5, totalNorm: 45, scales: { swing: 4.6, leadChanges: 9, pace: 1.6 } },
    cfb: { sigma: 16, totalNorm: 55, scales: { swing: 4.6, leadChanges: 9, pace: 1.6 } },
    nba: { sigma: 13, totalNorm: 228, scales: { swing: 6.5, leadChanges: 30, pace: 1.18 } },
    wnba: { sigma: 11, totalNorm: 164, scales: { swing: 6.5, leadChanges: 24, pace: 1.2 } },
    mcbb: { sigma: 11, totalNorm: 145, scales: { swing: 5.5, leadChanges: 22, pace: 1.3 } },
    wcbb: { sigma: 11.5, totalNorm: 135, scales: { swing: 5.5, leadChanges: 22, pace: 1.3 } },
    mlb: { runsPerTeam: 4.4, totalNorm: 8.8, scales: { swing: 3.6, leadChanges: 6, pace: 2.0 } },
    nhl: { goalsPerTeam: 3.1, totalNorm: 6.2, shotNorm: 58, scales: { swing: 2.6, leadChanges: 6, pace: 1.6 } },
    epl: { goalsPerGame: 2.85, totalNorm: 2.85, shotNorm: 25, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    ucl: { goalsPerGame: 3.1, totalNorm: 3.1, shotNorm: 25, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    uel: { goalsPerGame: 2.9, totalNorm: 2.9, shotNorm: 25, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    mls: { goalsPerGame: 3.0, totalNorm: 3.0, shotNorm: 25, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    nwsl: { goalsPerGame: 2.7, totalNorm: 2.7, shotNorm: 24, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    wsl: { goalsPerGame: 3.0, totalNorm: 3.0, shotNorm: 24, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    laliga: { goalsPerGame: 2.6, totalNorm: 2.6, shotNorm: 24, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    seriea: { goalsPerGame: 2.7, totalNorm: 2.7, shotNorm: 24, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    bundesliga: { goalsPerGame: 3.1, totalNorm: 3.1, shotNorm: 25, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    ligue1: { goalsPerGame: 2.8, totalNorm: 2.8, shotNorm: 24, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    eredivisie: { goalsPerGame: 3.1, totalNorm: 3.1, shotNorm: 25, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    spl: { goalsPerGame: 2.7, totalNorm: 2.7, shotNorm: 24, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    uecl: { goalsPerGame: 2.8, totalNorm: 2.8, shotNorm: 25, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    ligaf: { goalsPerGame: 2.9, totalNorm: 2.9, shotNorm: 22, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    premiereligue: { goalsPerGame: 2.9, totalNorm: 2.9, shotNorm: 22, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    vrouwen: { goalsPerGame: 3.2, totalNorm: 3.2, shotNorm: 22, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    // Test-only leagues (rating fixtures from World Cups and Olympics).
    wc: { goalsPerGame: 2.6, totalNorm: 2.6, shotNorm: 24, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    wwc: { goalsPerGame: 2.9, totalNorm: 2.9, shotNorm: 24, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    olysoc: { goalsPerGame: 2.8, totalNorm: 2.8, shotNorm: 24, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    olywsoc: { goalsPerGame: 2.9, totalNorm: 2.9, shotNorm: 24, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
    olyhockey: { goalsPerTeam: 2.8, totalNorm: 5.6, shotNorm: 56, scales: { swing: 2.6, leadChanges: 6, pace: 1.6 } },
    olywhockey: { goalsPerTeam: 2.8, totalNorm: 5.6, shotNorm: 56, scales: { swing: 2.6, leadChanges: 6, pace: 1.6 } },
    // Optional league: no backfill, so these defaults set the scale (normal-curve calibration).
    uwcl: { goalsPerGame: 3.2, totalNorm: 3.2, shotNorm: 24, scales: { swing: 2.2, leadChanges: 5, pace: 1.9 } },
  },

  // Used only if a league has no calibration file: raw score -> percentile via a normal curve.
  fallbackDistribution: { median: 0.3, spread: 0.3 }, // v5 composite across the core leagues

  // Rivalries by league: pairs of ESPN team ids. Add your own.
  rivalries: {
    nfl: [['13', '12'], ['13', '7'], ['13', '24'], ['13', '14']], // Raiders v Chiefs, Broncos, Chargers, Rams
    nba: [['13', '2'], ['13', '12'], ['13', '9']],               // Lakers v Celtics, Clippers, Warriors
    mlb: [['19', '26'], ['19', '25'], ['19', '3'], ['10', '2']],  // Dodgers v Giants, Padres, Angels; Yankees v Red Sox
    nhl: [['8', '25'], ['8', '18'], ['8', '37']],                // Kings v Ducks, Sharks, Golden Knights
    cfb: [['30', '26'], ['30', '87'], ['194', '130'], ['333', '2']], // USC v UCLA, Notre Dame; Ohio St v Michigan; Alabama v Auburn
    mcbb: [['30', '26'], ['150', '153']],                        // USC v UCLA; Duke v UNC
    wcbb: [['30', '26']],
    epl: [['364', '368'], ['364', '360'], ['364', '382'], ['359', '367']], // Liverpool v Everton, Man Utd, Man City; Arsenal v Spurs
    mls: [['18966', '187']],                                     // LAFC v LA Galaxy (El Trafico)
    nwsl: [['21422', '21423']],                                  // Angel City v San Diego Wave
    laliga: [['86', '83'], ['83', '93'], ['86', '1068']],        // El Clásico; Barça v Espanyol; Madrid derby
    seriea: [['110', '103'], ['111', '107'], ['104', '113']],    // Derby della Madonnina; Derby d'Italia; Derby della Capitale
    bundesliga: [['132', '124'], ['124', '131']],                // Der Klassiker; Revierderby
    ligue1: [['160', '176']],                                    // Le Classique
    eredivisie: [['139', '148'], ['139', '142']],                // De Klassieker; Ajax v PSV
    spl: [['256', '257']],                                       // Old Firm
  },

  // F1 race rating weights (race only; other sessions are not rated).
  f1: {
    // On-track passes and neutralisations carry the most weight; tuned on the labeled races with
    // every component kept meaningful (scripts/tune-rating.mjs --f1, constrained).
    weights: { leadChanges: 0.08, overtakes: 0.3, finalGap: 0.24, incidents: 0.22, recovery: 0.16 },
    scales: { leadChanges: 6, overtakes: 120 },
    closeGapSeconds: 1.5,
    chargeNorm: 10,             // places gained by a podium finisher after lap 1 (a reason only)
    recoveryPerDoubling: 6,     // winner's worst running position after lap 1: log2(pos) x 6, cap 30
    recoveryCap: 30,
    // Rating points: winning margin under 1 s / 0.25 s; each SC / red flag in the final third.
    bonus: { marginSecond: 4, marginQuarter: 7, lateSc: 3, lateScCap: 9 },
    // Circuits where passing is easy/hard nudge the pre-race prediction (substring match).
    overtakingCircuits: { up: ['Las Vegas', 'Interlagos', 'Bahrain', 'Shanghai', 'Spa', 'Baku', 'Jeddah', 'Miami', 'Austin'], down: ['Monaco', 'Hungaroring', 'Marina Bay', 'Zandvoort', 'Imola'] },
  },
};
