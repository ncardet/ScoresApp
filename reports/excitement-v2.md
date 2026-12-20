# Excitement model v2: before and after

Generated 2026-12-20T18:38Z by `scripts/excitement-report.mjs`. v1 is engine v5 (the model before this change); v2 is the banked + suspense + pressure model in `config/excitement.json`. Final ratings under v2 are the banked score alone.

## Fixtures (report targets)

| Game | Kind | Target | v1 | v2 | In range |
|---|---|---|---|---|---|
| super-bowl-li | positive | 97–100 | 98 | 90 | no (low) |
| ws-2011-g6 | positive | 97–100 | 94 | 100 | yes |
| ws-2016-g7 | positive | 95–99 | 80 | 88 | no (low) |
| ws-2025-g7 | positive | 95–99 | 100 | 100 | no (high) |
| thirteen-seconds | positive | 94–98 | 100 | 100 | no (high) |
| wc-2022-final | positive | 96–100 | 96 | 100 | yes |
| nhl-2013-bos-tor-g7 | positive | 92–96 | 88 | 100 | no (high) |
| nhl-2019-sj-vgk-g7 | positive | 92–96 | 100 | 100 | no (high) |
| ncaa-2016-final | positive | 93–97 | 80 | 80 | no (low) |
| wc-2018-bel-jpn | positive | 88–93 | 87 | 90 | yes |
| f1-2011-canada | positive | 92–96 | – | – | dropped: OpenF1 has no lap data before 2023 and ESPN has no F1 race summaries |
| f1-2005-japan | positive | 90–95 | – | – | dropped: OpenF1 has no lap data before 2023 and ESPN has no F1 race summaries |
| oly-2024-100m | positive | 92–97 | – | – | dropped: ESPN has no timing data for Olympic athletics; formula unit-tested in test/excitement-v2.test.mjs |
| oly-2008-100-fly | positive | 90–95 | – | – | dropped: ESPN has no timing data for Olympic swimming; formula unit-tested in test/excitement-v2.test.mjs |
| oly-2026-mens-hockey-final | positive | 88–93 | 70 | 74 | no (low) |
| scf-2024-g7 | borderline | 85–88 | 55 | 53 | no (low) |
| usa-alg-2010 | borderline | 85–90 | 67 | 68 | no (low) |
| arg-eng-1986 | outlier | 80–88 | – | – | dropped: ESPN has no 1986 World Cup play-by-play |
| usa-ger-2015-wwc | outlier | 78–86 | 47 | 47 | no (low) |
| super-bowl-xlviii | negative | 0–20 | 26 | 26 | no (high) |
| ger-bra-2014 | negative | 0–35 | 24 | 24 | yes |
| median-nfl-regular-season | negative | 50–55 | 52 | 52 | yes |

**5 of 17 verified fixtures are inside their target range.**

## Pass bar: great games at 85+

The prompt's bar is 66 of the 73 playlist games at 85+. The repo has 71 verified great-game fixtures (the report's playlist plus earlier hand-labeled great games; the rest could not be confirmed on ESPN or OpenF1). **v2: 46/71 at 85+ (v1: 45/71). The bar is not met.**

Below 85 under v2: cfb-2022-usc-ucla (68), epl-2024-bournemouth-luton (75), f1-2024-canada (72), f1-2024-sao-paulo (75), mcbb-2016-championship (80), mcbb-2023-fdu-purdue (77), mcbb-2025-championship (84), nba-2025-r2-g2-ind-cle (75), nfl-2023-super-bowl-lvii (77), nfl-2024-bengals-ravens (80), nfl-2025-afc-championship (71), nfl-2025-bills-ravens-divisional (58), nfl-2025-ravens-bills (72), nhl-2014-scf-g5 (79), nhl-2024-scf-g7 (53), nhl-2025-r1-g7-dal-col (84), olyhockey-2010-final (66), olyhockey-2026-final (74), olysoc-2016-final (83), wc-2010-usa-alg (68), wc-2014-final (76), wcbb-2024-usc-uconn (83), wcbb-2025-ucla-usc (72), wwc-2019-sf-usa-eng (57), wwc-2023-qf-aus-fra (82).

## Distribution (last full seasons, regular season)

Target: Dull 25% · OK 52% · Good 20% · Great 3%.

| League | Games | v1 Dull | v1 OK | v1 Good | v1 Great | v2 Dull | v2 OK | v2 Good | v2 Great | v2 median |
|---|---|---|---|---|---|---|---|---|---|---|
| BUN | 918 | 23.7% | 52.5% | 20.6% | 3.2% | 22.7% | 52.3% | 21.7% | 3.4% | 52 |
| CFB | 787 | 25.5% | 51.3% | 20.1% | 3.0% | 25.5% | 51.3% | 17.3% | 5.8% | 51 |
| EPL | 1140 | 23.8% | 52.5% | 20.6% | 3.2% | 22.9% | 52.9% | 21.0% | 3.2% | 52 |
| ERE | 918 | 23.7% | 52.8% | 20.4% | 3.1% | 23.0% | 52.7% | 21.0% | 3.3% | 52 |
| LIGA | 1140 | 23.8% | 52.5% | 20.6% | 3.2% | 23.2% | 52.2% | 21.1% | 3.5% | 53 |
| LIGA F | 718 | 23.8% | 52.4% | 20.6% | 3.2% | 23.5% | 52.4% | 20.8% | 3.3% | 52 |
| L1 | 917 | 23.8% | 52.5% | 20.6% | 3.2% | 22.9% | 52.6% | 21.3% | 3.3% | 52 |
| MCBB | 1286 | 25.6% | 51.7% | 19.4% | 3.3% | 25.7% | 51.5% | 16.9% | 6.0% | 51 |
| MLB | 1460 | 23.7% | 52.4% | 20.7% | 3.2% | 23.8% | 51.5% | 19.0% | 5.7% | 52 |
| MLS | 1424 | 23.7% | 53.1% | 20.2% | 3.0% | 22.9% | 52.7% | 21.1% | 3.3% | 52 |
| NBA | 1405 | 23.4% | 52.9% | 21.1% | 2.6% | 22.8% | 52.3% | 20.2% | 4.6% | 52 |
| NFL | 544 | 24.1% | 52.4% | 20.2% | 3.3% | 24.1% | 49.8% | 20.8% | 5.3% | 52 |
| NHL | 1413 | 23.8% | 52.9% | 20.2% | 3.1% | 23.6% | 49.7% | 21.0% | 5.7% | 52 |
| NWSL | 604 | 24.0% | 53.0% | 20.0% | 3.0% | 23.8% | 51.7% | 20.9% | 3.6% | 52 |
| PL F | 396 | 23.5% | 53.0% | 20.5% | 3.0% | 23.2% | 53.3% | 19.7% | 3.8% | 52 |
| Serie A | 1140 | 23.8% | 52.5% | 20.6% | 3.2% | 23.3% | 51.8% | 21.7% | 3.2% | 52 |
| SPL | 508 | 23.8% | 52.4% | 20.7% | 3.1% | 23.6% | 51.6% | 21.5% | 3.3% | 52 |
| UCL | 384 | 24.2% | 55.5% | 18.2% | 2.1% | 22.7% | 55.7% | 19.3% | 2.3% | 51 |
| UECL | 312 | 24.0% | 57.1% | 15.7% | 3.2% | 23.1% | 54.8% | 19.6% | 2.6% | 51 |
| UEL | 384 | 23.7% | 55.2% | 18.8% | 2.3% | 23.4% | 53.4% | 20.8% | 2.3% | 52 |
| ERE V | 392 | 23.7% | 52.6% | 20.7% | 3.1% | 23.2% | 52.8% | 20.9% | 3.1% | 52 |
| WCBB | 1263 | 25.7% | 52.0% | 19.3% | 2.9% | 25.8% | 51.8% | 18.1% | 4.3% | 51 |
| WNBA | 530 | 23.4% | 53.8% | 19.6% | 3.2% | 23.4% | 53.4% | 18.7% | 4.5% | 52 |
| WSL | 394 | 23.9% | 52.3% | 20.8% | 3.0% | 23.1% | 52.8% | 20.8% | 3.3% | 52 |

## A sample week per league

The most recent full week of each league in the backfill seasons. v1 and v2 are computed from the same measurements (MLB: v2 re-measured on the win-expectancy table).

### NFL (1 games, week ending 2026-02-08)

Mean v1 40.0 → v2 40.0; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-02-08 | SEA 29 @ NE 13 | 40 | 40 |

### College Football (1 games, week ending 2026-01-20)

Mean v1 67.0 → v2 68.0; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-01-20 | MIA 21 @ IU 27 | 67 | 68 |

### NBA (3 games, week ending 2026-06-14)

Mean v1 80.7 → v2 74.0; 1 game changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-06-11 | SA 106 @ NY 107 | 100 | 83 |
| 2026-06-14 | NY 94 @ SA 90 | 80 | 78 |
| 2026-06-09 | SA 115 @ NY 111 | 62 | 61 |

### WNBA (3 games, week ending 2026-11-01)

Mean v1 46.7 → v2 47.7; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-11-01 | ATL 63 @ GS 68 | 71 | 71 |
| 2026-10-27 | ATL 55 @ GS 64 | 47 | 47 |
| 2026-10-29 | GS 69 @ ATL 80 | 22 | 25 |

### NHL (3 games, week ending 2026-06-15)

Mean v1 43.3 → v2 43.0; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-06-10 | CAR 5 @ VGK 3 | 57 | 57 |
| 2026-06-12 | VGK 2 @ CAR 4 | 39 | 39 |
| 2026-06-15 | CAR 3 @ VGK 0 | 34 | 33 |

### MLB (5 games, week ending 2026-10-29)

Mean v1 60.6 → v2 60.8; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-10-28 | MIL 3 @ TB 4 | 100 | 100 |
| 2026-10-25 | TB 4 @ MIL 5 | 67 | 69 |
| 2026-10-24 | TB 2 @ MIL 3 | 68 | 67 |
| 2026-10-27 | MIL 10 @ TB 1 | 37 | 36 |
| 2026-10-29 | MIL 4 @ TB 1 | 31 | 32 |

### Men's College Basketball (3 games, week ending 2026-04-07)

Mean v1 60.0 → v2 56.3; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-04-07 | CONN 63 @ MICH 69 | 71 | 65 |
| 2026-04-04 | ILL 62 @ CONN 71 | 64 | 62 |
| 2026-04-05 | MICH 91 @ ARIZ 73 | 45 | 42 |

### Women's College Basketball (5 games, week ending 2026-04-05)

Mean v1 62.8 → v2 61.2; 1 game changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-04-03 | SC 62 @ CONN 48 | 77 | 74 |
| 2026-04-04 | TEX 44 @ UCLA 51 | 66 | 66 |
| 2026-03-31 | TCU 52 @ SC 78 | 65 | 62 |
| 2026-04-05 | SC 51 @ UCLA 79 | 60 | 57 |
| 2026-03-30 | MICH 41 @ TEX 77 | 46 | 47 |

### Premier League (14 games, week ending 2026-05-24)

Mean v1 50.8 → v2 51.0; 1 game changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-19 | MNC 1 @ BOU 1 | 85 | 83 |
| 2026-05-24 | AVL 2 @ MNC 1 | 68 | 68 |
| 2026-05-24 | BRE 1 @ LIV 1 | 62 | 61 |
| 2026-05-24 | CHE 1 @ SUN 2 | 58 | 61 |
| 2026-05-24 | BOU 1 @ NFO 1 | 58 | 57 |
| 2026-05-24 | WOL 1 @ BUR 1 | 56 | 55 |
| 2026-05-18 | BUR 0 @ ARS 1 | 39 | 38 |
| 2026-05-24 | MAN 3 @ BHA 0 | 33 | 34 |
| 2026-05-17 | WHU 1 @ NEW 3 | 14 | 17 |
| 2026-05-24 | ARS 2 @ CRY 1 | 47 | 49 |
| 2026-05-19 | TOT 1 @ CHE 2 | 52 | 53 |
| 2026-05-24 | EVE 0 @ TOT 1 | 53 | 52 |

### Women's Super League (7 games, week ending 2026-05-16)

Mean v1 54.0 → v2 54.9; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-16 | TOT 2 @ BHA 1 | 78 | 79 |
| 2026-05-16 | AVL 1 @ LCL 2 | 77 | 78 |
| 2026-05-13 | EVE 0 @ ARS 1 | 69 | 70 |
| 2026-05-16 | LEI 0 @ EVE 1 | 68 | 69 |
| 2026-05-16 | MAN 0 @ CHE 1 | 42 | 42 |
| 2026-05-16 | MNC 4 @ WHU 1 | 25 | 28 |
| 2026-05-16 | ARS 3 @ LIV 1 | 19 | 18 |

### Champions League (1 games, week ending 2026-05-30)

Mean v1 86.0 → v2 86.0; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-30 | ARS 1 @ PSG 1 | 86 | 86 |

### Europa League (1 games, week ending 2026-05-20)

Mean v1 34.0 → v2 34.0; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-20 | AVL 3 @ SCF 0 | 34 | 34 |

### LaLiga (11 games, week ending 2026-05-24)

Mean v1 46.1 → v2 47.1; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-23 | RAY 2 @ ALA 1 | 77 | 79 |
| 2026-05-23 | RSO 1 @ ESP 1 | 61 | 60 |
| 2026-05-23 | LEV 1 @ BET 2 | 58 | 59 |
| 2026-05-23 | BAR 1 @ VAL 3 | 52 | 56 |
| 2026-05-23 | ELC 1 @ GIR 1 | 55 | 55 |
| 2026-05-23 | OSA 0 @ GET 1 | 54 | 54 |
| 2026-05-23 | SEV 0 @ CEL 1 | 40 | 40 |
| 2026-05-23 | OVI 0 @ MLL 3 | 35 | 36 |
| 2026-05-17 | BET 1 @ BAR 3 | 26 | 28 |
| 2026-05-24 | ATM 1 @ VIL 5 | 26 | 28 |
| 2026-05-23 | ATH 2 @ RMA 4 | 23 | 23 |

### Serie A (10 games, week ending 2026-05-24)

Mean v1 56.0 → v2 56.3; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-23 | INT 3 @ BOL 3 | 77 | 78 |
| 2026-05-24 | JUV 2 @ TOR 2 | 78 | 77 |
| 2026-05-22 | ATA 1 @ FIO 1 | 72 | 72 |
| 2026-05-24 | CAG 2 @ MIL 1 | 69 | 69 |
| 2026-05-24 | SAS 0 @ PAR 1 | 62 | 63 |
| 2026-05-24 | GEN 0 @ LEC 1 | 48 | 48 |
| 2026-05-24 | ROMA 2 @ VER 0 | 42 | 42 |
| 2026-05-23 | PIS 1 @ LAZ 2 | 40 | 40 |
| 2026-05-24 | UDI 0 @ NAP 1 | 38 | 38 |
| 2026-05-24 | COMO 4 @ CRE 1 | 34 | 36 |

### Bundesliga (17 games, week ending 2026-05-16)

Mean v1 43.0 → v2 43.3; 1 game changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-16 | VFB 2 @ SGE 2 | 84 | 81 |
| 2026-05-16 | HSV 1 @ B04 1 | 68 | 68 |
| 2026-05-10 | FCU 3 @ M05 1 | 65 | 66 |
| 2026-05-10 | SCF 2 @ HSV 3 | 56 | 58 |
| 2026-05-16 | WOB 3 @ STP 1 | 46 | 47 |
| 2026-05-16 | DOR 2 @ SVW 0 | 46 | 45 |
| 2026-05-16 | FCA 0 @ FCU 4 | 30 | 30 |
| 2026-05-09 | BMG 1 @ FCA 3 | 28 | 27 |
| 2026-05-16 | KOE 1 @ MUN 5 | 3 | 4 |
| 2026-05-16 | RBL 1 @ SCF 4 | 34 | 38 |
| 2026-05-10 | HDH 3 @ KOE 1 | 41 | 42 |
| 2026-05-09 | B04 1 @ VFB 3 | 39 | 40 |

### Ligue 1 (18 games, week ending 2026-05-17)

Mean v1 54.3 → v2 54.8; 1 game changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-17 | MON 4 @ STR 5 | 89 | 89 |
| 2026-05-17 | PSG 1 @ PAR 2 | 84 | 86 |
| 2026-05-10 | LYON 1 @ TOU 2 | 68 | 70 |
| 2026-05-10 | STR 1 @ ANG 1 | 63 | 64 |
| 2026-05-10 | PAR 1 @ REN 2 | 62 | 64 |
| 2026-05-10 | LILL 1 @ MON 0 | 62 | 62 |
| 2026-05-17 | HAC 2 @ LOR 0 | 36 | 36 |
| 2026-05-17 | RCL 4 @ LYON 0 | 32 | 33 |
| 2026-05-17 | REN 1 @ OLM 3 | 7 | 8 |
| 2026-05-10 | BRE 0 @ PSG 1 | 59 | 60 |
| 2026-05-17 | METZ 0 @ NICE 0 | 53 | 52 |
| 2026-05-17 | AUX 2 @ LILL 0 | 46 | 47 |

### Eredivisie (12 games, week ending 2026-05-24)

Mean v1 53.8 → v2 54.5; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-17 | NAC 3 @ AZ 3 | 91 | 91 |
| 2026-05-24 | UTR 1 @ AJA 1 | 87 | 88 |
| 2026-05-17 | TEL 2 @ VOL 1 | 70 | 69 |
| 2026-05-21 | HEE 2 @ UTR 3 | 58 | 61 |
| 2026-05-17 | EXC 3 @ SPA 2 | 51 | 55 |
| 2026-05-17 | FEY 2 @ PEC 0 | 51 | 51 |
| 2026-05-17 | AJA 0 @ HEE 0 | 50 | 50 |
| 2026-05-17 | GRO 2 @ HER 1 | 44 | 45 |
| 2026-05-17 | GAE 1 @ NEC 2 | 39 | 39 |
| 2026-05-17 | TWE 1 @ PSV 5 | 36 | 37 |
| 2026-05-17 | FOR 0 @ UTR 2 | 34 | 34 |
| 2026-05-21 | GRO 0 @ AJA 2 | 34 | 34 |

### Scottish Premiership (12 games, week ending 2026-05-17)

Mean v1 53.3 → v2 53.9; 1 game changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-13 | CEL 3 @ MOT 2 | 71 | 73 |
| 2026-05-17 | ABE 2 @ DUN 3 | 72 | 73 |
| 2026-05-13 | HIBS 2 @ RAN 1 | 71 | 72 |
| 2026-05-16 | HOM 1 @ CEL 3 | 69 | 68 |
| 2026-05-12 | DUN 1 @ KIL 3 | 63 | 65 |
| 2026-05-17 | DUN 1 @ STM 1 | 61 | 60 |
| 2026-05-16 | MOT 1 @ HIBS 0 | 56 | 56 |
| 2026-05-12 | LIV 0 @ DUN 0 | 50 | 50 |
| 2026-05-12 | STM 2 @ ABE 0 | 45 | 44 |
| 2026-05-17 | KIL 4 @ LIV 1 | 37 | 38 |
| 2026-05-13 | FALK 0 @ HOM 3 | 25 | 24 |
| 2026-05-16 | RAN 5 @ FALK 2 | 20 | 24 |

### Liga F (16 games, week ending 2026-05-31)

Mean v1 53.1 → v2 53.4; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-26 | TEN 2 @ ATL 2 | 97 | 99 |
| 2026-05-26 | MCF 4 @ GRA 3 | 92 | 92 |
| 2026-05-26 | LEV 2 @ ALH 2 | 87 | 90 |
| 2026-05-27 | ESP 2 @ DEP 2 | 84 | 84 |
| 2026-05-31 | DUX 1 @ EIB 2 | 56 | 57 |
| 2026-05-31 | BAD 1 @ LEV 0 | 56 | 56 |
| 2026-05-26 | ATH 2 @ DUX 0 | 32 | 30 |
| 2026-05-31 | ALH 1 @ ATH 4 | 21 | 21 |
| 2026-05-31 | BAR 4 @ MCF 0 | 10 | 10 |
| 2026-05-31 | GRA 0 @ RMA 2 | 46 | 47 |
| 2026-05-31 | ATL 0 @ RSO 2 | 43 | 42 |
| 2026-05-31 | DEP 0 @ TEN 2 | 38 | 39 |

### Première Ligue (1 games, week ending 2026-05-29)

Mean v1 2.0 → v2 4.0; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-29 | PFC 0 @ LYON 5 | 2 | 4 |

### Vrouwen Eredivisie (6 games, week ending 2026-05-22)

Mean v1 47.3 → v2 48.3; 1 game changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-22 | UTR 2 @ HERA 1 | 84 | 85 |
| 2026-05-22 | PSV 2 @ TWE 1 | 65 | 68 |
| 2026-05-22 | AJA 3 @ HEE 1 | 46 | 47 |
| 2026-05-22 | EXC 0 @ AZ 1 | 44 | 44 |
| 2026-05-22 | PEC 0 @ ADO 3 | 37 | 37 |
| 2026-05-22 | NAC 0 @ FEY 3 | 8 | 9 |

### Conference League (1 games, week ending 2026-05-27)

Mean v1 56.0 → v2 55.0; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-05-27 | RAY 0 @ CRY 1 | 56 | 55 |

### NWSL (2 games, week ending 2026-11-22)

Mean v1 65.5 → v2 67.5; 0 games changed band.

| Date | Game | v1 | v2 |
|---|---|---|---|
| 2026-11-15 | KC 2 @ GFC 1 | 70 | 74 |
| 2026-11-22 | KC 2 @ WAS 1 | 61 | 61 |

## Live replays

`scripts/replay.mjs` replays a game step by step; plots are in `reports/replays/`. Columns: displayed rating (after the pre-game blend), Live, banked B, suspense S, pressure P.

### arsenal-manutd-2026-12-20

![arsenal-manutd-2026-12-20](replays/arsenal-manutd-2026-12-20.svg)

| Clock | Displayed | Live | B | S | P | Watch now |
|---|---|---|---|---|---|---|
| 1' | 53 | 45 | 42 | 46 | 0 |  |
| 8' | 51 | 41 | 44 | 37 | 6 |  |
| 15' | 50 | 42 | 44 | 37 | 12 |  |
| 22' | 50 | 46 | 44 | 38 | 40 |  |
| 29' | 51 | 50 | 43 | 38 | 92 |  |
| 36' | 48 | 45 | 42 | 31 | 86 |  |
| 43' | 45 | 42 | 34 | 30 | 66 |  |
| 50' | 43 | 41 | 36 | 27 | 72 |  |
| 57' | 49 | 49 | 41 | 37 | 72 |  |
| 64' | 44 | 44 | 43 | 37 | 28 |  |
| 71' | 50 | 50 | 44 | 37 | 70 | One goal in it · 19 min left |
| 78' | 54 | 54 | 55 | 36 | 76 | One goal in it · 12 min left |
| 85' | 51 | 51 | 55 | 33 | 62 | One goal in it · 5 min left |
| 90' | 44 | 44 | 44 |  |  | Final |

### nfl-2017-super-bowl-li

![nfl-2017-super-bowl-li](replays/nfl-2017-super-bowl-li.svg)

| Clock | Displayed | Live | B | S | P | Watch now |
|---|---|---|---|---|---|---|
| Q1 14:13 | 48 | 53 | 49 | 56 | 0 |  |
| Q1 8:47 | 50 | 58 | 53 | 61 | 0 |  |
| Q1 3:20 | 52 | 60 | 56 | 62 | 0 |  |
| Q2 12:53 | 59 | 70 | 62 | 66 | 40 |  |
| Q2 7:26 | 53 | 56 | 60 | 46 | 31 |  |
| Q2 1:60 | 33 | 27 | 53 | 10 | 0 |  |
| Q3 11:33 | 30 | 25 | 47 | 10 | 0 |  |
| Q3 6:06 | 27 | 24 | 46 | 10 | 0 |  |
| Q3 0:39 | 25 | 24 | 44 | 10 | 0 |  |
| Q4 10:12 | 24 | 23 | 44 | 10 | 0 |  |
| Q4 4:46 | 46 | 46 | 44 | 37 | 41 | One-score game · ATL has the ball · 4:46 left |
| OT | 55 | 55 | 84 | 18 | 69 | One-score game · NE has the ball · 9:19 left in OT |
| OT | 59 | 59 | 97 | 18 | 61 | One-score game · NE has the ball · 3:52 left in OT |
| OT | 90 | 90 | 90 |  |  | Final |

### nhl-2019-r1-g7-sj-vgk

![nhl-2019-r1-g7-sj-vgk](replays/nhl-2019-r1-g7-sj-vgk.svg)

| Clock | Displayed | Live | B | S | P | Watch now |
|---|---|---|---|---|---|---|
| P1 19:20 | 55 | 53 | 47 | 57 | 0 |  |
| P1 12:40 | 55 | 57 | 49 | 62 | 1 |  |
| P1 6:00 | 60 | 66 | 54 | 63 | 45 | Power play · one-goal game · 6:00 left in the 1st |
| P2 19:20 | 58 | 60 | 52 | 65 | 0 |  |
| P2 12:40 | 65 | 69 | 51 | 70 | 45 | Power play · one-goal game · 12:40 left in the 2nd |
| P2 6:01 | 49 | 48 | 49 | 46 | 7 |  |
| P3 19:21 | 45 | 43 | 43 | 44 | 0 |  |
| P3 12:41 | 24 | 22 | 40 | 10 | 0 |  |
| P3 6:01 | 65 | 65 | 80 | 50 | 17 | One-goal game · 6:01 left in the 3rd |
| OT | 100 | 100 | 100 | 103 | 13 | Playoff overtime · next goal wins |
| OT | 100 | 100 | 100 | 103 | 7 | Playoff overtime · next goal wins |
| OT | 100 | 100 | 100 | 103 | 7 | Playoff overtime · next goal wins |
| OT | 100 | 100 | 100 |  |  | Final |

