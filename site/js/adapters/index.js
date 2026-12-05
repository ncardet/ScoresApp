// Adapter registry: league key -> adapter. The rest of the app only talks to adapters through here.
import nfl from './nfl.js';
import cfb from './cfb.js';
import nba from './nba.js';
import wnba from './wnba.js';
import mcbb from './mcbb.js';
import wcbb from './wcbb.js';
import mlb from './mlb.js';
import nhl from './nhl.js';
import epl from './epl.js';
import ucl from './ucl.js';
import uel from './uel.js';
import mls from './mls.js';
import nwsl from './nwsl.js';
import wsl from './wsl.js';
import laliga from './laliga.js';
import bundesliga from './bundesliga.js';
import ligue1 from './ligue1.js';
import eredivisie from './eredivisie.js';
import spl from './spl.js';
import ligaf from './ligaf.js';
import premiereligue from './premiereligue.js';
import vrouwen from './vrouwen.js';
import f1 from './f1.js';
import seriea from './seriea.js';
import uecl from './uecl.js';
import uwcl from './uwcl.js';
import nascar from './nascar.js';
import tennis from './tennis.js';
import ufc from './ufc.js';

export const ADAPTERS = { nfl, cfb, nba, wnba, mcbb, wcbb, mlb, nhl, epl, ucl, uel, mls, nwsl, wsl, laliga, seriea, bundesliga, ligue1, eredivisie, spl, uecl, ligaf, premiereligue, vrouwen, f1, uwcl, nascar, tennis, ufc };

export function adapter(key) {
  const a = ADAPTERS[key];
  if (!a) throw new Error(`No adapter for league ${key}`);
  return a;
}
