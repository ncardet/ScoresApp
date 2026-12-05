# Pre-game prediction backtest

Generated 2026-12-05T23:43Z by `scripts/backtest.mjs`. Walk-forward: every number below is out of sample. Each test season was predicted by a model trained only on earlier seasons, using information available before kickoff (Elo, standings and simulations rebuilt as of the game date; closing lines only in the 0-2 day tier).

Targets are the post-game excitement ratings from our own algorithm. Metrics:

- **Spearman / within-day ρ:** rank correlation of predicted vs actual, overall and within each day (football: each week).
- **Top-10% ≥65:** share of the predicted top 10% of games that rated Good or better.
- **Great recall:** share of actual Great (85+) games that we had in our predicted top 20%.
- **AUC:** how well predictions separate Great from Dull games (0.5 = coin flip).
- **Brier:** accuracy of P(Great) (lower is better; ~0.11 = always guessing the base rate of 12.5%).
- **Sampling noise:** with n test games, a rank correlation has a standard error of about 1/√n (±0.06 for the NFL's 285) and the top-decile share about √(p(1−p)/(0.1·n)) (±9 points for the NFL). Smaller differences are ties, which is why the verdicts need +0.02 ρ *and* +5 points to call a win.
- **Leakage guard:** predictions only see `pregameView(game)` (no scores, status, plays or post-game records; series and aggregates are backed out). `test/predict.test.mjs` fails if a post-kickoff field changes a prediction.

## Summary (0-2 days out, model in use)

| League | Model | Within-day ρ | Spread-only ρ | Top-10% ≥65 | Spread-only top-10% | AUC Great vs Dull | Verdict |
|---|---|---|---|---|---|---|---|
| NFL | rules | 0.15 | 0.16 | 10% | 27% | 0.68 | falls short of spread-only |
| CFB | fitted | 0.41 | 0.43 | 44% | 42% | 0.82 | roughly ties spread-only |
| NBA | rules | 0.22 | 0.23 | 24% | 26% | 0.70 | roughly ties spread-only |
| WNBA | rules | 0.17 | 0.13 | 31% | 35% | 0.69 | roughly ties spread-only |
| NHL | rules | 0.03 | 0.01 | 24% | 18% | 0.60 | roughly ties spread-only |
| MLB | rules | -0.00 | 0.02 | 18% | 27% | 0.53 | falls short of spread-only |
| MCBB | rules | 0.40 | 0.40 | 40% | 42% | 0.89 | roughly ties spread-only |
| WCBB | fitted | 0.59 | 0.58 | 57% | 49% | 0.89 | roughly ties spread-only |
| EPL | fitted | 0.11 | 0.09 | 29% | 20% | 0.64 | roughly ties spread-only |
| WSL | rules | 0.28 | 0.24 | 36% | 21% | 0.45 | clearly beats spread-only |
| UCL | rules | 0.17 | 0.12 | 32% | 18% | 0.70 | clearly beats spread-only |
| UEL | fitted | 0.09 | 0.07 | 24% | 21% | 0.62 | roughly ties spread-only |
| LALIGA | fitted | 0.22 | 0.19 | 30% | 28% | 0.77 | roughly ties spread-only |
| SERIEA | fitted | 0.09 | 0.07 | 24% | 17% | 0.57 | clearly beats spread-only |
| BUNDESLIGA | rules | 0.06 | 0.07 | 19% | 19% | 0.59 | roughly ties spread-only |
| LIGUE1 | rules | -0.01 | -0.01 | 25% | 26% | 0.58 | roughly ties spread-only |
| EREDIVISIE | rules | 0.11 | 0.14 | 29% | 19% | 0.62 | falls short of spread-only |
| SPL | fitted | 0.21 | 0.25 | 37% | 37% | 0.61 | falls short of spread-only |
| LIGAF | rules | 0.14 | 0.14 | 21% | 15% | 0.64 | roughly ties spread-only |
| PREMIERELIGUE | rules | 0.37 | 0.35 | 32% | 43% | 0.48 | falls short of spread-only |
| VROUWEN | rules | 0.13 | 0.22 | 39% | 30% | 0.74 | falls short of spread-only |
| UECL | rules | 0.13 | 0.20 | 25% | 16% | 0.64 | falls short of spread-only |
| MLS | rules | 0.08 | 0.10 | 28% | 17% | 0.59 | falls short of spread-only |
| NWSL | rules | 0.15 | 0.12 | 31% | 23% | 0.56 | clearly beats spread-only |
| F1 | rules | -0.06 | — | 33% | 31% | 0.46 | has no spread-only baseline (no lines or ratings to derive one) |

## NFL

Seasons 2024, 2025 · 570 games backfilled · tested on 2025 (trained only on earlier seasons) · 26 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 285 | 0.13 | 0.12 | 41% | 36% | 0.60 | 0.037 | 14.6 |
| 0-2 days | Rules (config) | 285 | 0.14 | 0.15 | 10% | 36% | 0.68 | — | 15.5 |
| 0-2 days | Spread only | 285 | 0.14 | 0.16 | 27% | 27% | 0.58 | — | 14.6 |
| 0-2 days | 538-style quality+importance | 285 | 0.06 | 0.09 | 31% | 27% | 0.70 | — | 14.7 |
| 0-2 days | Constant base rate | 285 | — | — | 25% | 20% | 0.50 | — | 14.7 |
| 0-2 days, closing line | **Fitted ridge** | 105 | 0.27 | 0.27 | 45% | 60% | 0.79 | 0.046 | 15.3 |
| 0-2 days, closing line | Rules (config) | 105 | 0.32 | 0.31 | 27% | 80% | 0.94 | — | 15.1 |
| 0-2 days, closing line | Spread only | 105 | 0.33 | 0.32 | 55% | 60% | 0.88 | — | 15.3 |
| 3-7 days | **Fitted ridge** | 285 | 0.13 | 0.10 | 31% | 27% | 0.61 | 0.037 | 14.6 |
| 3-7 days | Rules (config) | 285 | 0.14 | 0.17 | 28% | 36% | 0.64 | — | 15.4 |
| 3-7 days | Spread only | 285 | 0.14 | 0.14 | 34% | 9% | 0.60 | — | 14.6 |
| 3-7 days | 538-style quality+importance | 285 | 0.06 | 0.08 | 31% | 27% | 0.62 | — | 14.7 |
| 3-7 days | Constant base rate | 285 | — | — | 25% | 20% | 0.50 | — | 14.7 |
| 8-14 days | **Fitted ridge** | 285 | 0.10 | 0.10 | 34% | 36% | 0.55 | 0.037 | 14.6 |
| 8-14 days | Rules (config) | 285 | 0.13 | 0.14 | 24% | 45% | 0.64 | — | 15.3 |
| 8-14 days | Spread only | 285 | 0.08 | 0.08 | 14% | 0% | 0.50 | — | 14.6 |
| 8-14 days | 538-style quality+importance | 285 | 0.07 | 0.08 | 28% | 45% | 0.71 | — | 14.7 |
| 8-14 days | Constant base rate | 285 | — | — | 25% | 20% | 0.50 | — | 14.7 |

**Verdict (0-2 days, rules model):** falls short of spread-only on within-day correlation (0.15 vs 0.16) and top-decile precision (10% vs 27%). Closing line available for 37% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 285 | 2% | 4% |
| 5-10% | 0 | — | — |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 49.4 (median rating 52.1), playoff 43.7 (median 49.2); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.30.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.079 |
| quality | 0.091 |
| importance | 0.018 |
| stakes | 0.016 |
| style | 0.075 |
| narrative | 0.396 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | 0.157 |
| closeAbs | -4.139 |
| closeAbs2 | -13.692 |
| intercept | 52.37 |

</details>

## CFB

Seasons 2023, 2024, 2025 · 864 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 58 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 581 | 0.47 | 0.41 | 44% | 22% | 0.82 | 0.038 | 13.2 |
| 0-2 days | Rules (config) | 581 | 0.46 | 0.39 | 38% | 17% | 0.83 | — | 12.9 |
| 0-2 days | Spread only | 581 | 0.46 | 0.43 | 42% | 22% | 0.81 | — | 13.3 |
| 0-2 days | 538-style quality+importance | 581 | 0.36 | 0.32 | 35% | 17% | 0.69 | — | 14.0 |
| 0-2 days | Constant base rate | 581 | — | — | 26% | 20% | 0.50 | — | 14.5 |
| 0-2 days, closing line | **Fitted ridge** | 43 | 0.44 | 0.32 | 20% | 0% | 1.00 | 0.023 | 11.2 |
| 0-2 days, closing line | Rules (config) | 43 | 0.37 | 0.32 | 40% | 0% | 1.00 | — | 11.1 |
| 0-2 days, closing line | Spread only | 43 | 0.41 | 0.25 | 14% | 0% | 1.00 | — | 11.6 |
| 3-7 days | **Fitted ridge** | 581 | 0.47 | 0.41 | 41% | 26% | 0.81 | 0.039 | 13.2 |
| 3-7 days | Rules (config) | 581 | 0.46 | 0.40 | 38% | 22% | 0.82 | — | 13.0 |
| 3-7 days | Spread only | 581 | 0.46 | 0.43 | 42% | 26% | 0.80 | — | 13.3 |
| 3-7 days | 538-style quality+importance | 581 | 0.36 | 0.32 | 35% | 17% | 0.68 | — | 14.0 |
| 3-7 days | Constant base rate | 581 | — | — | 26% | 20% | 0.50 | — | 14.5 |
| 8-14 days | **Fitted ridge** | 581 | 0.47 | 0.39 | 37% | 30% | 0.82 | 0.038 | 13.1 |
| 8-14 days | Rules (config) | 581 | 0.46 | 0.40 | 35% | 17% | 0.83 | — | 12.9 |
| 8-14 days | Spread only | 581 | 0.47 | 0.41 | 41% | 30% | 0.81 | — | 13.3 |
| 8-14 days | 538-style quality+importance | 581 | 0.36 | 0.32 | 33% | 26% | 0.70 | — | 14.0 |
| 8-14 days | Constant base rate | 581 | — | — | 26% | 20% | 0.50 | — | 14.5 |

**Verdict (0-2 days, fitted model):** roughly ties spread-only on within-day correlation (0.41 vs 0.43) and top-decile precision (44% vs 42%). Closing line available for 7% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 580 | 3% | 4% |
| 5-10% | 1 | 5% | 0% |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **fitted**. Base rate regular 45.9 (median rating 51.4), playoff 45.9 (median 62.0); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.92.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.232 |
| quality | 0.624 |
| importance | 0 |
| stakes | 0.102 |
| style | 0.119 |
| narrative | 0.475 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.338 |
| closeAbs | -10.216 |
| closeAbs2 | -24.335 |
| intercept | 52.97 |

</details>

## NBA

Seasons 2025, 2026 · 2643 games backfilled · tested on 2026 (trained only on earlier seasons) · 169 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 1322 | 0.23 | 0.23 | 27% | 28% | 0.69 | 0.029 | 14.0 |
| 0-2 days | Rules (config) | 1322 | 0.20 | 0.22 | 24% | 35% | 0.70 | — | 14.2 |
| 0-2 days | Spread only | 1322 | 0.23 | 0.23 | 26% | 28% | 0.67 | — | 14.0 |
| 0-2 days | 538-style quality+importance | 1322 | 0.09 | 0.08 | 26% | 35% | 0.67 | — | 14.2 |
| 0-2 days | Constant base rate | 1322 | — | — | 23% | 20% | 0.50 | — | 14.2 |
| 0-2 days, closing line | **Fitted ridge** | 1070 | 0.24 | 0.24 | 26% | 27% | 0.72 | 0.030 | 14.2 |
| 0-2 days, closing line | Rules (config) | 1070 | 0.21 | 0.24 | 23% | 39% | 0.72 | — | 14.3 |
| 0-2 days, closing line | Spread only | 1070 | 0.24 | 0.24 | 23% | 27% | 0.70 | — | 14.2 |
| 3-7 days | **Fitted ridge** | 1322 | 0.16 | 0.16 | 24% | 18% | 0.64 | 0.029 | 14.1 |
| 3-7 days | Rules (config) | 1322 | 0.15 | 0.16 | 22% | 30% | 0.66 | — | 14.5 |
| 3-7 days | Spread only | 1322 | 0.16 | 0.17 | 29% | 18% | 0.62 | — | 14.1 |
| 3-7 days | 538-style quality+importance | 1322 | 0.10 | 0.07 | 24% | 35% | 0.67 | — | 14.2 |
| 3-7 days | Constant base rate | 1322 | — | — | 23% | 20% | 0.50 | — | 14.2 |
| 8-14 days | **Fitted ridge** | 1322 | 0.16 | 0.16 | 20% | 18% | 0.63 | 0.029 | 14.1 |
| 8-14 days | Rules (config) | 1322 | 0.14 | 0.16 | 22% | 25% | 0.64 | — | 14.5 |
| 8-14 days | Spread only | 1322 | 0.15 | 0.17 | 25% | 23% | 0.62 | — | 14.1 |
| 8-14 days | 538-style quality+importance | 1322 | 0.08 | 0.07 | 22% | 33% | 0.63 | — | 14.2 |
| 8-14 days | Constant base rate | 1322 | — | — | 23% | 20% | 0.50 | — | 14.2 |

**Verdict (0-2 days, rules model):** roughly ties spread-only on within-day correlation (0.22 vs 0.23) and top-decile precision (24% vs 26%). Closing line available for 81% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 1322 | 3% | 3% |
| 5-10% | 0 | — | — |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 50.8 (median rating 52.3), playoff 48.7 (median 53.5); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.43.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.103 |
| quality | 0.182 |
| importance | 0.08 |
| stakes | -0.037 |
| style | 0.016 |
| narrative | 0.077 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.132 |
| closeAbs | -4.367 |
| closeAbs2 | -12.067 |
| intercept | 53.26 |

</details>

## WNBA

Seasons 2025, 2026 · 663 games backfilled · tested on 2026 (trained only on earlier seasons) · 47 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 352 | 0.23 | 0.11 | 33% | 25% | 0.67 | 0.044 | 14.7 |
| 0-2 days | Rules (config) | 352 | 0.22 | 0.17 | 31% | 31% | 0.69 | — | 14.8 |
| 0-2 days | Spread only | 352 | 0.23 | 0.13 | 35% | 25% | 0.64 | — | 14.7 |
| 0-2 days | 538-style quality+importance | 352 | 0.11 | -0.01 | 22% | 19% | 0.64 | — | 15.0 |
| 0-2 days | Constant base rate | 352 | — | — | 25% | 20% | 0.50 | — | 15.0 |
| 0-2 days, closing line | **Fitted ridge** | 352 | 0.23 | 0.11 | 33% | 25% | 0.67 | 0.044 | 14.7 |
| 0-2 days, closing line | Rules (config) | 352 | 0.22 | 0.17 | 31% | 31% | 0.69 | — | 14.8 |
| 0-2 days, closing line | Spread only | 352 | 0.23 | 0.13 | 35% | 25% | 0.64 | — | 14.7 |
| 3-7 days | **Fitted ridge** | 352 | 0.24 | 0.11 | 31% | 31% | 0.70 | 0.044 | 14.8 |
| 3-7 days | Rules (config) | 352 | 0.21 | 0.11 | 25% | 38% | 0.70 | — | 15.0 |
| 3-7 days | Spread only | 352 | 0.26 | 0.20 | 44% | 31% | 0.71 | — | 14.8 |
| 3-7 days | 538-style quality+importance | 352 | 0.11 | -0.06 | 19% | 19% | 0.66 | — | 15.0 |
| 3-7 days | Constant base rate | 352 | — | — | 25% | 20% | 0.50 | — | 15.0 |
| 8-14 days | **Fitted ridge** | 352 | 0.23 | 0.16 | 36% | 25% | 0.68 | 0.044 | 14.9 |
| 8-14 days | Rules (config) | 352 | 0.20 | 0.09 | 33% | 38% | 0.68 | — | 15.1 |
| 8-14 days | Spread only | 352 | 0.24 | 0.21 | 33% | 25% | 0.68 | — | 14.9 |
| 8-14 days | 538-style quality+importance | 352 | 0.12 | 0.07 | 25% | 19% | 0.67 | — | 15.0 |
| 8-14 days | Constant base rate | 352 | — | — | 25% | 20% | 0.50 | — | 15.0 |

**Verdict (0-2 days, rules model):** roughly ties spread-only on within-day correlation (0.17 vs 0.13) and top-decile precision (31% vs 35%). Closing line available for 100% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 351 | 2% | 4% |
| 5-10% | 1 | 5% | 100% |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 47.9 (median rating 51.7), playoff 49.0 (median 56.9); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.52.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.119 |
| quality | 0.177 |
| importance | 0.116 |
| stakes | 0.091 |
| style | -0.023 |
| narrative | 0.307 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.09 |
| closeAbs | -5.392 |
| closeAbs2 | -14.773 |
| intercept | 52.77 |

</details>

## NHL

Seasons 2025, 2026 · 2799 games backfilled · tested on 2026 (trained only on earlier seasons) · 168 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 1394 | -0.04 | -0.00 | 23% | 5% | 0.38 | 0.029 | 14.5 |
| 0-2 days | Rules (config) | 1394 | 0.02 | 0.03 | 24% | 29% | 0.60 | — | 14.8 |
| 0-2 days | Spread only | 1394 | 0.00 | 0.01 | 18% | 24% | 0.57 | — | 14.5 |
| 0-2 days | 538-style quality+importance | 1394 | -0.02 | -0.01 | 23% | 22% | 0.44 | — | 14.5 |
| 0-2 days | Constant base rate | 1394 | — | — | 25% | 20% | 0.50 | — | 14.4 |
| 0-2 days, closing line | **Fitted ridge** | 1018 | -0.04 | 0.00 | 24% | 6% | 0.36 | 0.031 | 15.1 |
| 0-2 days, closing line | Rules (config) | 1018 | 0.02 | 0.03 | 23% | 31% | 0.62 | — | 15.6 |
| 0-2 days, closing line | Spread only | 1018 | 0.00 | 0.01 | 17% | 28% | 0.58 | — | 15.1 |
| 3-7 days | **Fitted ridge** | 1394 | -0.02 | 0.02 | 24% | 7% | 0.41 | 0.029 | 14.5 |
| 3-7 days | Rules (config) | 1394 | 0.05 | 0.05 | 26% | 20% | 0.59 | — | 14.6 |
| 3-7 days | Spread only | 1394 | 0.05 | 0.05 | 22% | 15% | 0.51 | — | 14.5 |
| 3-7 days | 538-style quality+importance | 1394 | -0.05 | -0.03 | 25% | 17% | 0.41 | — | 14.5 |
| 3-7 days | Constant base rate | 1394 | — | — | 25% | 20% | 0.50 | — | 14.4 |
| 8-14 days | **Fitted ridge** | 1394 | -0.02 | 0.01 | 21% | 12% | 0.42 | 0.029 | 14.5 |
| 8-14 days | Rules (config) | 1394 | 0.04 | 0.04 | 24% | 22% | 0.57 | — | 14.7 |
| 8-14 days | Spread only | 1394 | 0.02 | 0.04 | 23% | 17% | 0.47 | — | 14.5 |
| 8-14 days | 538-style quality+importance | 1394 | -0.04 | -0.02 | 25% | 20% | 0.42 | — | 14.5 |
| 8-14 days | Constant base rate | 1394 | — | — | 25% | 20% | 0.50 | — | 14.4 |

**Verdict (0-2 days, rules model):** roughly ties spread-only on within-day correlation (0.03 vs 0.01) and top-decile precision (24% vs 18%). Closing line available for 73% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 1379 | 2% | 3% |
| 5-10% | 15 | 7% | 0% |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 51.8 (median rating 52.3), playoff 53.0 (median 54.5); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.13.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.036 |
| quality | 0.003 |
| importance | 0.049 |
| stakes | 0.072 |
| style | -0.031 |
| narrative | 0.096 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | 0 |
| closeAbs | -0.763 |
| closeAbs2 | -2.922 |
| intercept | 51.81 |

</details>

## MLB

Seasons 2025, 2026 · 4946 games backfilled · tested on 2026 (trained only on earlier seasons) · 87 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 2469 | 0.00 | -0.00 | 18% | 22% | 0.51 | 0.028 | 13.6 |
| 0-2 days | Rules (config) | 2469 | 0.00 | -0.00 | 18% | 18% | 0.53 | — | 14.1 |
| 0-2 days | Spread only | 2469 | 0.02 | 0.02 | 27% | 26% | 0.53 | — | 13.6 |
| 0-2 days | 538-style quality+importance | 2469 | 0.01 | 0.00 | 22% | 24% | 0.52 | — | 13.6 |
| 0-2 days | Constant base rate | 2469 | — | — | 22% | 20% | 0.50 | — | 13.6 |
| 0-2 days, closing line | **Fitted ridge** | 2469 | 0.00 | -0.00 | 18% | 22% | 0.51 | 0.028 | 13.6 |
| 0-2 days, closing line | Rules (config) | 2469 | 0.00 | -0.00 | 18% | 18% | 0.53 | — | 14.1 |
| 0-2 days, closing line | Spread only | 2469 | 0.02 | 0.02 | 27% | 26% | 0.53 | — | 13.6 |
| 3-7 days | **Fitted ridge** | 2469 | 0.02 | -0.00 | 19% | 22% | 0.55 | 0.028 | 13.6 |
| 3-7 days | Rules (config) | 2469 | 0.01 | -0.00 | 17% | 21% | 0.54 | — | 14.2 |
| 3-7 days | Spread only | 2469 | 0.04 | 0.03 | 19% | 19% | 0.55 | — | 13.6 |
| 3-7 days | 538-style quality+importance | 2469 | -0.00 | -0.00 | 22% | 26% | 0.53 | — | 13.6 |
| 3-7 days | Constant base rate | 2469 | — | — | 22% | 20% | 0.50 | — | 13.6 |
| 8-14 days | **Fitted ridge** | 2469 | 0.01 | 0.00 | 18% | 19% | 0.54 | 0.028 | 13.6 |
| 8-14 days | Rules (config) | 2469 | -0.00 | -0.01 | 21% | 17% | 0.52 | — | 14.2 |
| 8-14 days | Spread only | 2469 | 0.02 | 0.01 | 21% | 14% | 0.52 | — | 13.6 |
| 8-14 days | 538-style quality+importance | 2469 | 0.01 | 0.01 | 25% | 25% | 0.54 | — | 13.6 |
| 8-14 days | Constant base rate | 2469 | — | — | 22% | 20% | 0.50 | — | 13.6 |

**Verdict (0-2 days, rules model):** falls short of spread-only on within-day correlation (-0.00 vs 0.02) and top-decile precision (18% vs 27%). Closing line available for 100% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 2469 | 3% | 3% |
| 5-10% | 0 | — | — |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 50.6 (median rating 51.4), playoff 49.8 (median 52.3); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.13.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.045 |
| quality | 0.046 |
| importance | -0.008 |
| stakes | 0.045 |
| style | -0.08 |
| narrative | -0.003 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.364 |
| closeAbs | -3.145 |
| closeAbs2 | -21.826 |
| intercept | 51.59 |

</details>

## MCBB

Seasons 2024, 2025, 2026 · 2427 games backfilled · tested on 2025, 2026 (trained only on earlier seasons) · 203 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 1601 | 0.50 | 0.41 | 42% | 36% | 0.88 | 0.033 | 12.6 |
| 0-2 days | Rules (config) | 1601 | 0.49 | 0.40 | 40% | 38% | 0.89 | — | 12.7 |
| 0-2 days | Spread only | 1601 | 0.48 | 0.40 | 42% | 35% | 0.87 | — | 12.8 |
| 0-2 days | 538-style quality+importance | 1601 | 0.38 | 0.29 | 38% | 49% | 0.82 | — | 14.1 |
| 0-2 days | Constant base rate | 1601 | — | — | 25% | 20% | 0.50 | — | 14.5 |
| 0-2 days, closing line | **Fitted ridge** | 673 | 0.55 | 0.40 | 38% | 32% | 0.94 | 0.027 | 11.8 |
| 0-2 days, closing line | Rules (config) | 673 | 0.53 | 0.41 | 42% | 26% | 0.95 | — | 12.2 |
| 0-2 days, closing line | Spread only | 673 | 0.55 | 0.41 | 39% | 32% | 0.94 | — | 11.9 |
| 3-7 days | **Fitted ridge** | 1601 | 0.50 | 0.39 | 41% | 36% | 0.88 | 0.033 | 12.9 |
| 3-7 days | Rules (config) | 1601 | 0.49 | 0.37 | 36% | 40% | 0.89 | — | 12.8 |
| 3-7 days | Spread only | 1601 | 0.49 | 0.39 | 43% | 33% | 0.86 | — | 13.0 |
| 3-7 days | 538-style quality+importance | 1601 | 0.37 | 0.27 | 37% | 44% | 0.82 | — | 14.1 |
| 3-7 days | Constant base rate | 1601 | — | — | 25% | 20% | 0.50 | — | 14.5 |
| 8-14 days | **Fitted ridge** | 1601 | 0.50 | 0.39 | 41% | 35% | 0.87 | 0.033 | 12.9 |
| 8-14 days | Rules (config) | 1601 | 0.49 | 0.37 | 36% | 35% | 0.88 | — | 12.8 |
| 8-14 days | Spread only | 1601 | 0.49 | 0.37 | 41% | 40% | 0.86 | — | 13.0 |
| 8-14 days | 538-style quality+importance | 1601 | 0.36 | 0.26 | 35% | 40% | 0.81 | — | 14.1 |
| 8-14 days | Constant base rate | 1601 | — | — | 25% | 20% | 0.50 | — | 14.5 |

**Verdict (0-2 days, rules model):** roughly ties spread-only on within-day correlation (0.40 vs 0.40) and top-decile precision (40% vs 42%). Closing line available for 42% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 1155 | 2% | 3% |
| 5-10% | 446 | 6% | 5% |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 45.4 (median rating 52.6), playoff 41.3 (median 56.7); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 1.22.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.248 |
| quality | 0.837 |
| importance | 0 |
| stakes | 0.218 |
| style | 0.196 |
| narrative | -0.009 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | 0 |
| closeAbs | -10.882 |
| closeAbs2 | -25.458 |
| intercept | 51.77 |

</details>

## WCBB

Seasons 2024, 2025, 2026 · 2229 games backfilled · tested on 2025, 2026 (trained only on earlier seasons) · 201 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 1481 | 0.60 | 0.59 | 57% | 48% | 0.89 | 0.036 | 12.6 |
| 0-2 days | Rules (config) | 1481 | 0.61 | 0.55 | 55% | 50% | 0.90 | — | 12.4 |
| 0-2 days | Spread only | 1481 | 0.52 | 0.58 | 49% | 39% | 0.83 | — | 13.2 |
| 0-2 days | 538-style quality+importance | 1481 | 0.50 | 0.41 | 47% | 38% | 0.85 | — | 14.6 |
| 0-2 days | Constant base rate | 1481 | — | — | 24% | 20% | 0.50 | — | 15.2 |
| 0-2 days, closing line | **Fitted ridge** | 580 | 0.74 | 0.65 | 64% | 39% | 0.99 | 0.054 | 12.2 |
| 0-2 days, closing line | Rules (config) | 580 | 0.70 | 0.62 | 62% | 45% | 0.97 | — | 12.6 |
| 0-2 days, closing line | Spread only | 580 | 0.77 | 0.70 | 56% | 33% | 1.00 | — | 12.7 |
| 3-7 days | **Fitted ridge** | 1481 | 0.66 | 0.56 | 54% | 45% | 0.96 | 0.035 | 12.9 |
| 3-7 days | Rules (config) | 1481 | 0.66 | 0.53 | 55% | 43% | 0.96 | — | 12.4 |
| 3-7 days | Spread only | 1481 | 0.62 | 0.57 | 48% | 45% | 0.93 | — | 13.3 |
| 3-7 days | 538-style quality+importance | 1481 | 0.50 | 0.40 | 45% | 34% | 0.84 | — | 14.6 |
| 3-7 days | Constant base rate | 1481 | — | — | 24% | 20% | 0.50 | — | 15.2 |
| 8-14 days | **Fitted ridge** | 1481 | 0.66 | 0.55 | 52% | 43% | 0.96 | 0.035 | 12.9 |
| 8-14 days | Rules (config) | 1481 | 0.66 | 0.54 | 55% | 45% | 0.96 | — | 12.4 |
| 8-14 days | Spread only | 1481 | 0.61 | 0.55 | 38% | 41% | 0.93 | — | 13.3 |
| 8-14 days | 538-style quality+importance | 1481 | 0.50 | 0.39 | 43% | 36% | 0.85 | — | 14.7 |
| 8-14 days | Constant base rate | 1481 | — | — | 24% | 20% | 0.50 | — | 15.2 |

**Verdict (0-2 days, fitted model):** roughly ties spread-only on within-day correlation (0.59 vs 0.58) and top-decile precision (57% vs 49%). Closing line available for 39% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 1162 | 1% | 3% |
| 5-10% | 283 | 7% | 7% |
| 10-15% | 34 | 11% | 15% |
| 15-20% | 1 | 18% | 0% |
| 20-30% | 1 | 20% | 0% |
| 30-100% | 0 | — | — |

Model in use: **fitted**. Base rate regular 45.9 (median rating 51.9), playoff 47.8 (median 60.9); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 1.34.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.243 |
| quality | 0.989 |
| importance | 0 |
| stakes | 0.411 |
| style | 0.681 |
| narrative | 0.429 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | 0 |
| closeAbs | -11.097 |
| closeAbs2 | -23.105 |
| intercept | 51.31 |

</details>

## EPL

Seasons 2023, 2024, 2025 · 1140 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 0 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 760 | 0.08 | 0.11 | 29% | 19% | 0.64 | 0.027 | 13.7 |
| 0-2 days | Rules (config) | 760 | 0.04 | 0.05 | 28% | 29% | 0.59 | — | 14.5 |
| 0-2 days | Spread only | 760 | 0.07 | 0.09 | 20% | 10% | 0.61 | — | 13.7 |
| 0-2 days | 538-style quality+importance | 760 | -0.01 | 0.00 | 22% | 43% | 0.54 | — | 13.7 |
| 0-2 days | Constant base rate | 760 | — | — | 23% | 20% | 0.50 | — | 13.7 |
| 0-2 days, closing line | **Fitted ridge** | 250 | 0.08 | 0.08 | 20% | 13% | 0.60 | 0.031 | 14.8 |
| 0-2 days, closing line | Rules (config) | 250 | 0.04 | -0.04 | 30% | 13% | 0.50 | — | 15.4 |
| 0-2 days, closing line | Spread only | 250 | 0.07 | 0.08 | 16% | 0% | 0.63 | — | 14.8 |
| 3-7 days | **Fitted ridge** | 760 | 0.08 | 0.11 | 26% | 19% | 0.65 | 0.027 | 13.7 |
| 3-7 days | Rules (config) | 760 | 0.06 | 0.04 | 26% | 29% | 0.60 | — | 14.4 |
| 3-7 days | Spread only | 760 | 0.08 | 0.09 | 17% | 14% | 0.60 | — | 13.7 |
| 3-7 days | 538-style quality+importance | 760 | -0.00 | 0.02 | 26% | 38% | 0.55 | — | 13.7 |
| 3-7 days | Constant base rate | 760 | — | — | 23% | 20% | 0.50 | — | 13.7 |
| 8-14 days | **Fitted ridge** | 760 | 0.08 | 0.10 | 25% | 14% | 0.64 | 0.027 | 13.7 |
| 8-14 days | Rules (config) | 760 | 0.06 | 0.06 | 31% | 24% | 0.60 | — | 14.3 |
| 8-14 days | Spread only | 760 | 0.08 | 0.08 | 18% | 5% | 0.61 | — | 13.7 |
| 8-14 days | 538-style quality+importance | 760 | 0.01 | 0.00 | 24% | 33% | 0.52 | — | 13.7 |
| 8-14 days | Constant base rate | 760 | — | — | 23% | 20% | 0.50 | — | 13.7 |

**Verdict (0-2 days, fitted model):** roughly ties spread-only on within-day correlation (0.11 vs 0.09) and top-decile precision (29% vs 20%). Closing line available for 33% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 744 | 3% | 3% |
| 5-10% | 16 | 5% | 0% |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **fitted**. Base rate regular 51.3 (median rating 52.0); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.17.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.043 |
| quality | 0.13 |
| importance | -0.019 |
| stakes | 0 |
| style | -0.072 |
| narrative | 0.17 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.189 |
| closeAbs | -2.479 |
| closeAbs2 | -8.124 |
| intercept | 52.61 |

</details>

## WSL

Seasons 2023, 2024, 2025 · 394 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 0 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 264 | 0.29 | 0.22 | 25% | 25% | 0.59 | 0.016 | 13.3 |
| 0-2 days | Rules (config) | 264 | 0.20 | 0.28 | 36% | 0% | 0.45 | — | 13.8 |
| 0-2 days | Spread only | 264 | 0.28 | 0.24 | 21% | 25% | 0.52 | — | 13.4 |
| 0-2 days | 538-style quality+importance | 264 | 0.06 | 0.15 | 22% | 25% | 0.60 | — | 13.6 |
| 0-2 days | Constant base rate | 264 | — | — | 23% | 20% | 0.50 | — | 13.6 |
| 0-2 days, closing line | **Fitted ridge** | 68 | 0.42 | 0.51 | 14% | — | — | 0.001 | 16.0 |
| 0-2 days, closing line | Rules (config) | 68 | 0.14 | 0.26 | 14% | — | — | — | 17.2 |
| 0-2 days, closing line | Spread only | 68 | 0.40 | 0.44 | 14% | — | — | — | 16.1 |
| 3-7 days | **Fitted ridge** | 264 | 0.28 | 0.28 | 29% | 25% | 0.55 | 0.016 | 13.4 |
| 3-7 days | Rules (config) | 264 | 0.20 | 0.22 | 46% | 0% | 0.50 | — | 13.8 |
| 3-7 days | Spread only | 264 | 0.28 | 0.29 | 36% | 25% | 0.51 | — | 13.4 |
| 3-7 days | 538-style quality+importance | 264 | 0.05 | 0.15 | 34% | 25% | 0.59 | — | 13.6 |
| 3-7 days | Constant base rate | 264 | — | — | 23% | 20% | 0.50 | — | 13.6 |
| 8-14 days | **Fitted ridge** | 264 | 0.27 | 0.28 | 18% | 25% | 0.55 | 0.017 | 13.4 |
| 8-14 days | Rules (config) | 264 | 0.19 | 0.20 | 40% | 0% | 0.41 | — | 13.8 |
| 8-14 days | Spread only | 264 | 0.27 | 0.29 | 32% | 0% | 0.49 | — | 13.4 |
| 8-14 days | 538-style quality+importance | 264 | 0.06 | 0.12 | 26% | 25% | 0.64 | — | 13.6 |
| 8-14 days | Constant base rate | 264 | — | — | 23% | 20% | 0.50 | — | 13.6 |

**Verdict (0-2 days, rules model):** clearly beats spread-only on within-day correlation (0.28 vs 0.24) and top-decile precision (36% vs 21%). Closing line available for 26% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 163 | 4% | 2% |
| 5-10% | 96 | 7% | 1% |
| 10-15% | 5 | 10% | 0% |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 51.1 (median rating 52.0); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.32.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.119 |
| quality | 0.024 |
| importance | -0.146 |
| stakes | 0 |
| style | -0.063 |
| narrative | 0 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.725 |
| closeAbs | -7.345 |
| closeAbs2 | -19.353 |
| intercept | 54.9 |

</details>

## UCL

Seasons 2023, 2024, 2025 · 503 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 119 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 378 | 0.15 | 0.12 | 29% | 59% | 0.66 | 0.043 | 14.6 |
| 0-2 days | Rules (config) | 378 | 0.18 | 0.17 | 32% | 47% | 0.70 | — | 15.7 |
| 0-2 days | Spread only | 378 | 0.12 | 0.12 | 18% | 29% | 0.57 | — | 14.8 |
| 0-2 days | 538-style quality+importance | 378 | 0.03 | 0.10 | 25% | 12% | 0.38 | — | 15.2 |
| 0-2 days | Constant base rate | 378 | — | — | 23% | 20% | 0.50 | — | 14.6 |
| 0-2 days, closing line | **Fitted ridge** | 99 | 0.22 | 0.24 | 30% | 57% | 0.78 | 0.065 | 17.1 |
| 0-2 days, closing line | Rules (config) | 99 | 0.24 | 0.31 | 18% | 57% | 0.76 | — | 18.3 |
| 0-2 days, closing line | Spread only | 99 | 0.24 | 0.30 | 40% | 29% | 0.71 | — | 17.2 |
| 3-7 days | **Fitted ridge** | 378 | 0.14 | 0.12 | 37% | 53% | 0.67 | 0.043 | 14.8 |
| 3-7 days | Rules (config) | 378 | 0.11 | 0.13 | 32% | 41% | 0.63 | — | 15.9 |
| 3-7 days | Spread only | 378 | 0.11 | 0.11 | 24% | 29% | 0.55 | — | 14.9 |
| 3-7 days | 538-style quality+importance | 378 | 0.03 | 0.09 | 24% | 12% | 0.37 | — | 15.2 |
| 3-7 days | Constant base rate | 378 | — | — | 23% | 20% | 0.50 | — | 14.6 |
| 8-14 days | **Fitted ridge** | 378 | 0.15 | 0.13 | 37% | 47% | 0.67 | 0.042 | 14.7 |
| 8-14 days | Rules (config) | 378 | 0.13 | 0.13 | 33% | 47% | 0.66 | — | 15.8 |
| 8-14 days | Spread only | 378 | 0.11 | 0.10 | 24% | 29% | 0.57 | — | 14.9 |
| 8-14 days | 538-style quality+importance | 378 | 0.03 | 0.07 | 23% | 12% | 0.37 | — | 15.2 |
| 8-14 days | Constant base rate | 378 | — | — | 23% | 20% | 0.50 | — | 14.6 |

**Verdict (0-2 days, rules model):** clearly beats spread-only on within-day correlation (0.17 vs 0.12) and top-decile precision (32% vs 18%). Closing line available for 26% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 360 | 1% | 4% |
| 5-10% | 15 | 7% | 13% |
| 10-15% | 3 | 12% | 33% |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 48.4 (median rating 51.1), playoff 53.4 (median 56.6); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.28.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.091 |
| quality | 0.297 |
| importance | -0.092 |
| stakes | 0.103 |
| style | 0.213 |
| narrative | 0 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.063 |
| closeAbs | -5.294 |
| closeAbs2 | -21.161 |
| intercept | 53 |

</details>

## UEL

Seasons 2023, 2024, 2025 · 519 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 135 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 378 | 0.11 | 0.09 | 24% | 15% | 0.62 | 0.034 | 13.5 |
| 0-2 days | Rules (config) | 378 | 0.05 | 0.08 | 18% | 23% | 0.58 | — | 15.4 |
| 0-2 days | Spread only | 378 | 0.11 | 0.07 | 21% | 15% | 0.64 | — | 13.5 |
| 0-2 days | 538-style quality+importance | 378 | -0.08 | 0.08 | 21% | 31% | 0.39 | — | 13.6 |
| 0-2 days | Constant base rate | 378 | — | — | 22% | 20% | 0.50 | — | 13.5 |
| 0-2 days, closing line | **Fitted ridge** | 99 | 0.23 | 0.14 | 20% | 25% | 0.70 | 0.039 | 16.6 |
| 0-2 days, closing line | Rules (config) | 99 | 0.05 | 0.08 | 18% | 0% | 0.60 | — | 18.9 |
| 0-2 days, closing line | Spread only | 99 | 0.24 | 0.11 | 30% | 25% | 0.75 | — | 16.6 |
| 3-7 days | **Fitted ridge** | 378 | 0.08 | 0.08 | 26% | 15% | 0.59 | 0.034 | 13.6 |
| 3-7 days | Rules (config) | 378 | 0.03 | 0.07 | 20% | 38% | 0.57 | — | 15.6 |
| 3-7 days | Spread only | 378 | 0.07 | 0.05 | 21% | 15% | 0.58 | — | 13.6 |
| 3-7 days | 538-style quality+importance | 378 | -0.08 | 0.06 | 21% | 23% | 0.38 | — | 13.6 |
| 3-7 days | Constant base rate | 378 | — | — | 22% | 20% | 0.50 | — | 13.5 |
| 8-14 days | **Fitted ridge** | 378 | 0.08 | 0.09 | 26% | 15% | 0.64 | 0.034 | 13.6 |
| 8-14 days | Rules (config) | 378 | 0.03 | 0.04 | 26% | 31% | 0.60 | — | 15.6 |
| 8-14 days | Spread only | 378 | 0.08 | 0.07 | 24% | 15% | 0.64 | — | 13.6 |
| 8-14 days | 538-style quality+importance | 378 | -0.08 | 0.07 | 18% | 31% | 0.38 | — | 13.6 |
| 8-14 days | Constant base rate | 378 | — | — | 22% | 20% | 0.50 | — | 13.5 |

**Verdict (0-2 days, fitted model):** roughly ties spread-only on within-day correlation (0.09 vs 0.07) and top-decile precision (24% vs 21%). Closing line available for 26% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 193 | 4% | 3% |
| 5-10% | 180 | 6% | 4% |
| 10-15% | 4 | 12% | 0% |
| 15-20% | 1 | 15% | 0% |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **fitted**. Base rate regular 49.3 (median rating 51.2), playoff 52.5 (median 55.1); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.12.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.102 |
| quality | 0.102 |
| importance | -0.041 |
| stakes | -0.065 |
| style | 0.09 |
| narrative | 0 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.477 |
| closeAbs | -5.615 |
| closeAbs2 | -23.398 |
| intercept | 52.95 |

</details>

## LALIGA

Seasons 2023, 2024, 2025 · 1140 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 0 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 760 | 0.23 | 0.22 | 30% | 33% | 0.77 | 0.027 | 13.8 |
| 0-2 days | Rules (config) | 760 | 0.20 | 0.18 | 30% | 48% | 0.77 | — | 13.8 |
| 0-2 days | Spread only | 760 | 0.23 | 0.19 | 28% | 43% | 0.76 | — | 13.8 |
| 0-2 days | 538-style quality+importance | 760 | 0.02 | -0.02 | 22% | 52% | 0.57 | — | 13.9 |
| 0-2 days | Constant base rate | 760 | — | — | 23% | 20% | 0.50 | — | 13.9 |
| 0-2 days, closing line | **Fitted ridge** | 241 | 0.38 | 0.39 | 44% | 44% | 0.88 | 0.036 | 14.9 |
| 0-2 days, closing line | Rules (config) | 241 | 0.30 | 0.28 | 35% | 33% | 0.83 | — | 14.7 |
| 0-2 days, closing line | Spread only | 241 | 0.35 | 0.40 | 28% | 44% | 0.87 | — | 14.9 |
| 3-7 days | **Fitted ridge** | 760 | 0.21 | 0.20 | 28% | 29% | 0.74 | 0.027 | 13.8 |
| 3-7 days | Rules (config) | 760 | 0.20 | 0.17 | 25% | 38% | 0.73 | — | 13.7 |
| 3-7 days | Spread only | 760 | 0.21 | 0.18 | 28% | 38% | 0.75 | — | 13.8 |
| 3-7 days | 538-style quality+importance | 760 | 0.02 | -0.04 | 23% | 43% | 0.55 | — | 13.9 |
| 3-7 days | Constant base rate | 760 | — | — | 23% | 20% | 0.50 | — | 13.9 |
| 8-14 days | **Fitted ridge** | 760 | 0.20 | 0.19 | 24% | 19% | 0.76 | 0.027 | 13.8 |
| 8-14 days | Rules (config) | 760 | 0.19 | 0.20 | 33% | 33% | 0.72 | — | 13.8 |
| 8-14 days | Spread only | 760 | 0.21 | 0.18 | 25% | 33% | 0.77 | — | 13.8 |
| 8-14 days | 538-style quality+importance | 760 | -0.00 | -0.05 | 24% | 48% | 0.53 | — | 13.9 |
| 8-14 days | Constant base rate | 760 | — | — | 23% | 20% | 0.50 | — | 13.9 |

**Verdict (0-2 days, fitted model):** roughly ties spread-only on within-day correlation (0.22 vs 0.19) and top-decile precision (30% vs 28%). Closing line available for 32% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 752 | 3% | 3% |
| 5-10% | 7 | 8% | 0% |
| 10-15% | 1 | 10% | 100% |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **fitted**. Base rate regular 50.4 (median rating 52.0); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.40.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.084 |
| quality | -0.104 |
| importance | 0.077 |
| stakes | 0 |
| style | -0.208 |
| narrative | 0.002 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.55 |
| closeAbs | -5.246 |
| closeAbs2 | -15.724 |
| intercept | 53.24 |

</details>

## SERIEA

Seasons 2023, 2024, 2025 · 1140 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 0 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 760 | 0.14 | 0.09 | 24% | 19% | 0.57 | 0.027 | 13.8 |
| 0-2 days | Rules (config) | 760 | 0.11 | 0.00 | 24% | 29% | 0.57 | — | 14.1 |
| 0-2 days | Spread only | 760 | 0.14 | 0.07 | 17% | 19% | 0.53 | — | 13.8 |
| 0-2 days | 538-style quality+importance | 760 | -0.06 | 0.07 | 18% | 24% | 0.44 | — | 13.9 |
| 0-2 days | Constant base rate | 760 | — | — | 22% | 20% | 0.50 | — | 13.9 |
| 0-2 days, closing line | **Fitted ridge** | 237 | 0.21 | 0.16 | 25% | 33% | 0.68 | 0.025 | 16.0 |
| 0-2 days, closing line | Rules (config) | 237 | 0.13 | 0.08 | 28% | 33% | 0.61 | — | 15.8 |
| 0-2 days, closing line | Spread only | 237 | 0.25 | 0.14 | 21% | 33% | 0.67 | — | 16.0 |
| 3-7 days | **Fitted ridge** | 760 | 0.11 | 0.06 | 20% | 10% | 0.58 | 0.027 | 13.8 |
| 3-7 days | Rules (config) | 760 | 0.09 | 0.01 | 24% | 29% | 0.56 | — | 14.2 |
| 3-7 days | Spread only | 760 | 0.11 | 0.04 | 13% | 10% | 0.54 | — | 13.8 |
| 3-7 days | 538-style quality+importance | 760 | -0.06 | 0.05 | 19% | 19% | 0.41 | — | 13.9 |
| 3-7 days | Constant base rate | 760 | — | — | 22% | 20% | 0.50 | — | 13.9 |
| 8-14 days | **Fitted ridge** | 760 | 0.11 | 0.03 | 20% | 14% | 0.58 | 0.027 | 13.8 |
| 8-14 days | Rules (config) | 760 | 0.10 | 0.05 | 23% | 19% | 0.53 | — | 14.1 |
| 8-14 days | Spread only | 760 | 0.11 | 0.03 | 18% | 5% | 0.54 | — | 13.8 |
| 8-14 days | 538-style quality+importance | 760 | -0.06 | 0.01 | 18% | 19% | 0.42 | — | 13.9 |
| 8-14 days | Constant base rate | 760 | — | — | 22% | 20% | 0.50 | — | 13.9 |

**Verdict (0-2 days, fitted model):** clearly beats spread-only on within-day correlation (0.09 vs 0.07) and top-decile precision (24% vs 17%). Closing line available for 31% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 697 | 3% | 3% |
| 5-10% | 56 | 6% | 0% |
| 10-15% | 7 | 13% | 29% |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **fitted**. Base rate regular 50.9 (median rating 52.0); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.23.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.065 |
| quality | 0.008 |
| importance | -0.008 |
| stakes | 0 |
| style | -0.087 |
| narrative | 0.337 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.116 |
| closeAbs | -2.812 |
| closeAbs2 | -8.777 |
| intercept | 52.8 |

</details>

## BUNDESLIGA

Seasons 2023, 2024, 2025 · 918 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 0 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 612 | 0.07 | 0.04 | 29% | 11% | 0.58 | 0.030 | 14.3 |
| 0-2 days | Rules (config) | 612 | 0.04 | 0.06 | 19% | 32% | 0.59 | — | 15.1 |
| 0-2 days | Spread only | 612 | 0.06 | 0.07 | 19% | 11% | 0.55 | — | 14.3 |
| 0-2 days | 538-style quality+importance | 612 | -0.01 | -0.02 | 23% | 16% | 0.43 | — | 14.3 |
| 0-2 days | Constant base rate | 612 | — | — | 24% | 20% | 0.50 | — | 14.3 |
| 0-2 days, closing line | **Fitted ridge** | 189 | 0.15 | 0.07 | 37% | 17% | 0.69 | 0.031 | 15.5 |
| 0-2 days, closing line | Rules (config) | 189 | 0.07 | 0.11 | 21% | 33% | 0.65 | — | 16.3 |
| 0-2 days, closing line | Spread only | 189 | 0.13 | 0.04 | 26% | 17% | 0.64 | — | 15.6 |
| 3-7 days | **Fitted ridge** | 612 | 0.07 | 0.01 | 31% | 21% | 0.58 | 0.030 | 14.3 |
| 3-7 days | Rules (config) | 612 | 0.06 | 0.03 | 21% | 42% | 0.61 | — | 14.9 |
| 3-7 days | Spread only | 612 | 0.06 | 0.05 | 19% | 16% | 0.56 | — | 14.3 |
| 3-7 days | 538-style quality+importance | 612 | -0.00 | 0.02 | 24% | 26% | 0.43 | — | 14.3 |
| 3-7 days | Constant base rate | 612 | — | — | 24% | 20% | 0.50 | — | 14.3 |
| 8-14 days | **Fitted ridge** | 612 | 0.07 | 0.05 | 29% | 21% | 0.58 | 0.030 | 14.3 |
| 8-14 days | Rules (config) | 612 | 0.06 | 0.08 | 26% | 42% | 0.62 | — | 14.9 |
| 8-14 days | Spread only | 612 | 0.06 | 0.08 | 23% | 16% | 0.55 | — | 14.3 |
| 8-14 days | 538-style quality+importance | 612 | -0.01 | 0.03 | 21% | 21% | 0.43 | — | 14.3 |
| 8-14 days | Constant base rate | 612 | — | — | 24% | 20% | 0.50 | — | 14.3 |

**Verdict (0-2 days, rules model):** roughly ties spread-only on within-day correlation (0.06 vs 0.07) and top-decile precision (19% vs 19%). Closing line available for 31% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 610 | 3% | 3% |
| 5-10% | 2 | 6% | 0% |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 51.1 (median rating 52.0); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.22.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.056 |
| quality | 0.068 |
| importance | -0.043 |
| stakes | 0 |
| style | -0.024 |
| narrative | 0.378 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.137 |
| closeAbs | -3.422 |
| closeAbs2 | -10.275 |
| intercept | 52.94 |

</details>

## LIGUE1

Seasons 2023, 2024, 2025 · 917 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 0 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 611 | 0.03 | -0.01 | 18% | 6% | 0.47 | 0.026 | 14.4 |
| 0-2 days | Rules (config) | 611 | 0.04 | -0.01 | 25% | 31% | 0.58 | — | 15.0 |
| 0-2 days | Spread only | 611 | 0.02 | -0.01 | 26% | 19% | 0.50 | — | 14.4 |
| 0-2 days | 538-style quality+importance | 611 | -0.06 | -0.00 | 29% | 13% | 0.34 | — | 14.4 |
| 0-2 days | Constant base rate | 611 | — | — | 23% | 20% | 0.50 | — | 14.4 |
| 0-2 days, closing line | **Fitted ridge** | 170 | 0.06 | 0.06 | 6% | 14% | 0.52 | 0.040 | 15.9 |
| 0-2 days, closing line | Rules (config) | 170 | -0.05 | -0.00 | 18% | 0% | 0.48 | — | 17.0 |
| 0-2 days, closing line | Spread only | 170 | 0.09 | 0.08 | 6% | 0% | 0.62 | — | 15.9 |
| 3-7 days | **Fitted ridge** | 611 | 0.02 | 0.01 | 19% | 13% | 0.48 | 0.026 | 14.4 |
| 3-7 days | Rules (config) | 611 | 0.00 | -0.03 | 22% | 25% | 0.55 | — | 15.1 |
| 3-7 days | Spread only | 611 | 0.01 | 0.00 | 23% | 38% | 0.50 | — | 14.4 |
| 3-7 days | 538-style quality+importance | 611 | -0.07 | 0.02 | 25% | 31% | 0.35 | — | 14.4 |
| 3-7 days | Constant base rate | 611 | — | — | 23% | 20% | 0.50 | — | 14.4 |
| 8-14 days | **Fitted ridge** | 611 | 0.03 | -0.03 | 16% | 25% | 0.50 | 0.026 | 14.3 |
| 8-14 days | Rules (config) | 611 | 0.01 | -0.00 | 25% | 25% | 0.58 | — | 15.1 |
| 8-14 days | Spread only | 611 | 0.01 | -0.01 | 23% | 38% | 0.50 | — | 14.4 |
| 8-14 days | 538-style quality+importance | 611 | -0.06 | -0.01 | 27% | 25% | 0.37 | — | 14.4 |
| 8-14 days | Constant base rate | 611 | — | — | 23% | 20% | 0.50 | — | 14.4 |

**Verdict (0-2 days, rules model):** roughly ties spread-only on within-day correlation (-0.01 vs -0.01) and top-decile precision (25% vs 26%). Closing line available for 28% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 611 | 3% | 3% |
| 5-10% | 0 | — | — |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 51.1 (median rating 52.0); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.07.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.03 |
| quality | 0.036 |
| importance | -0.031 |
| stakes | 0 |
| style | -0.192 |
| narrative | -1.152 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.841 |
| closeAbs | -1.996 |
| closeAbs2 | -8.382 |
| intercept | 52.69 |

</details>

## EREDIVISIE

Seasons 2023, 2024, 2025 · 927 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 9 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 618 | 0.12 | 0.11 | 19% | 33% | 0.64 | 0.033 | 14.0 |
| 0-2 days | Rules (config) | 618 | 0.13 | 0.11 | 29% | 24% | 0.62 | — | 14.2 |
| 0-2 days | Spread only | 618 | 0.15 | 0.14 | 19% | 33% | 0.68 | — | 14.0 |
| 0-2 days | 538-style quality+importance | 618 | -0.00 | 0.03 | 20% | 19% | 0.53 | — | 14.2 |
| 0-2 days | Constant base rate | 618 | — | — | 23% | 20% | 0.50 | — | 14.1 |
| 0-2 days, closing line | **Fitted ridge** | 169 | 0.16 | 0.15 | 24% | 43% | 0.70 | 0.039 | 15.5 |
| 0-2 days, closing line | Rules (config) | 169 | 0.13 | 0.07 | 29% | 43% | 0.66 | — | 15.1 |
| 0-2 days, closing line | Spread only | 169 | 0.21 | 0.15 | 41% | 43% | 0.78 | — | 15.5 |
| 3-7 days | **Fitted ridge** | 618 | 0.13 | 0.12 | 18% | 33% | 0.66 | 0.033 | 13.9 |
| 3-7 days | Rules (config) | 618 | 0.14 | 0.11 | 29% | 38% | 0.67 | — | 14.2 |
| 3-7 days | Spread only | 618 | 0.15 | 0.16 | 19% | 29% | 0.69 | — | 14.0 |
| 3-7 days | 538-style quality+importance | 618 | 0.01 | 0.05 | 24% | 19% | 0.53 | — | 14.2 |
| 3-7 days | Constant base rate | 618 | — | — | 23% | 20% | 0.50 | — | 14.1 |
| 8-14 days | **Fitted ridge** | 618 | 0.12 | 0.13 | 16% | 29% | 0.65 | 0.033 | 14.0 |
| 8-14 days | Rules (config) | 618 | 0.13 | 0.09 | 29% | 33% | 0.64 | — | 14.2 |
| 8-14 days | Spread only | 618 | 0.14 | 0.16 | 23% | 29% | 0.69 | — | 14.0 |
| 8-14 days | 538-style quality+importance | 618 | -0.00 | 0.02 | 21% | 14% | 0.52 | — | 14.2 |
| 8-14 days | Constant base rate | 618 | — | — | 23% | 20% | 0.50 | — | 14.1 |

**Verdict (0-2 days, rules model):** falls short of spread-only on within-day correlation (0.11 vs 0.14) and top-decile precision (29% vs 19%). Closing line available for 27% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 610 | 2% | 3% |
| 5-10% | 5 | 8% | 0% |
| 10-15% | 2 | 12% | 50% |
| 15-20% | 1 | 17% | 0% |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 51.6 (median rating 51.9); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.28.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.059 |
| quality | 0.123 |
| importance | -0.015 |
| stakes | 0.414 |
| style | -0.224 |
| narrative | 0.141 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.299 |
| closeAbs | -4.663 |
| closeAbs2 | -12.824 |
| intercept | 53.34 |

</details>

## SPL

Seasons 2023, 2024, 2025 · 508 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 0 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 456 | 0.21 | 0.21 | 37% | 21% | 0.61 | 0.030 | 13.8 |
| 0-2 days | Rules (config) | 456 | 0.19 | 0.12 | 33% | 29% | 0.59 | — | 14.0 |
| 0-2 days | Spread only | 456 | 0.22 | 0.25 | 37% | 14% | 0.60 | — | 13.8 |
| 0-2 days | 538-style quality+importance | 456 | 0.00 | 0.05 | 22% | 36% | 0.50 | — | 14.2 |
| 0-2 days | Constant base rate | 456 | — | — | 23% | 20% | 0.50 | — | 14.1 |
| 0-2 days, closing line | **Fitted ridge** | 133 | 0.28 | 0.33 | 50% | 33% | 0.68 | 0.022 | 14.2 |
| 0-2 days, closing line | Rules (config) | 133 | 0.20 | 0.08 | 36% | 33% | 0.55 | — | 14.6 |
| 0-2 days, closing line | Spread only | 133 | 0.28 | 0.33 | 57% | 0% | 0.75 | — | 14.2 |
| 3-7 days | **Fitted ridge** | 456 | 0.22 | 0.24 | 35% | 14% | 0.61 | 0.030 | 13.8 |
| 3-7 days | Rules (config) | 456 | 0.22 | 0.19 | 33% | 29% | 0.61 | — | 13.9 |
| 3-7 days | Spread only | 456 | 0.23 | 0.24 | 28% | 14% | 0.61 | — | 13.8 |
| 3-7 days | 538-style quality+importance | 456 | -0.00 | 0.00 | 24% | 36% | 0.51 | — | 14.2 |
| 3-7 days | Constant base rate | 456 | — | — | 23% | 20% | 0.50 | — | 14.1 |
| 8-14 days | **Fitted ridge** | 456 | 0.22 | 0.24 | 30% | 14% | 0.59 | 0.030 | 13.8 |
| 8-14 days | Rules (config) | 456 | 0.22 | 0.20 | 30% | 21% | 0.60 | — | 13.9 |
| 8-14 days | Spread only | 456 | 0.23 | 0.26 | 30% | 14% | 0.60 | — | 13.8 |
| 8-14 days | 538-style quality+importance | 456 | 0.01 | -0.02 | 22% | 36% | 0.49 | — | 14.2 |
| 8-14 days | Constant base rate | 456 | — | — | 23% | 20% | 0.50 | — | 14.1 |

**Verdict (0-2 days, fitted model):** falls short of spread-only on within-day correlation (0.21 vs 0.25) and top-decile precision (37% vs 37%). Closing line available for 29% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 456 | 2% | 3% |
| 5-10% | 0 | — | — |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **fitted**. Base rate regular 50.5 (median rating 52.0); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.43.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.11 |
| quality | -0.016 |
| importance | 0.023 |
| stakes | 0 |
| style | -0.06 |
| narrative | -0.085 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.154 |
| closeAbs | -6.456 |
| closeAbs2 | -19.281 |
| intercept | 53.68 |

</details>

## LIGAF

Seasons 2023, 2024, 2025 · 718 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 0 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 480 | 0.25 | 0.10 | 15% | 33% | 0.76 | 0.025 | 13.4 |
| 0-2 days | Rules (config) | 480 | 0.16 | 0.14 | 21% | 17% | 0.64 | — | 13.6 |
| 0-2 days | Spread only | 480 | 0.24 | 0.14 | 15% | 33% | 0.77 | — | 13.5 |
| 0-2 days | 538-style quality+importance | 480 | 0.04 | -0.09 | 25% | 33% | 0.58 | — | 13.8 |
| 0-2 days | Constant base rate | 480 | — | — | 21% | 20% | 0.50 | — | 13.7 |
| 0-2 days, closing line | **Fitted ridge** | 105 | 0.34 | 0.21 | 9% | 50% | 0.76 | 0.019 | 15.5 |
| 0-2 days, closing line | Rules (config) | 105 | 0.23 | 0.26 | 9% | 0% | 0.69 | — | 14.8 |
| 0-2 days, closing line | Spread only | 105 | 0.40 | 0.28 | 27% | 50% | 0.89 | — | 15.5 |
| 3-7 days | **Fitted ridge** | 480 | 0.24 | 0.08 | 13% | 25% | 0.75 | 0.025 | 13.5 |
| 3-7 days | Rules (config) | 480 | 0.15 | 0.14 | 22% | 17% | 0.65 | — | 13.8 |
| 3-7 days | Spread only | 480 | 0.22 | 0.12 | 6% | 25% | 0.73 | — | 13.5 |
| 3-7 days | 538-style quality+importance | 480 | 0.06 | -0.05 | 23% | 33% | 0.56 | — | 13.8 |
| 3-7 days | Constant base rate | 480 | — | — | 21% | 20% | 0.50 | — | 13.7 |
| 8-14 days | **Fitted ridge** | 480 | 0.25 | 0.11 | 15% | 25% | 0.75 | 0.025 | 13.4 |
| 8-14 days | Rules (config) | 480 | 0.19 | 0.13 | 22% | 17% | 0.65 | — | 13.5 |
| 8-14 days | Spread only | 480 | 0.22 | 0.14 | 8% | 25% | 0.73 | — | 13.5 |
| 8-14 days | 538-style quality+importance | 480 | 0.04 | -0.06 | 22% | 25% | 0.59 | — | 13.8 |
| 8-14 days | Constant base rate | 480 | — | — | 21% | 20% | 0.50 | — | 13.7 |

**Verdict (0-2 days, rules model):** roughly ties spread-only on within-day correlation (0.14 vs 0.14) and top-decile precision (21% vs 15%). Closing line available for 22% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 340 | 2% | 2% |
| 5-10% | 139 | 6% | 4% |
| 10-15% | 1 | 10% | 0% |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 51.7 (median rating 52.0); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.43.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.089 |
| quality | -0.142 |
| importance | 0.03 |
| stakes | 0 |
| style | -0.666 |
| narrative | 0 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -1.054 |
| closeAbs | -5.975 |
| closeAbs2 | -17.15 |
| intercept | 54.26 |

</details>

## PREMIERELIGUE

Seasons 2023, 2024, 2025 · 406 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 10 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 270 | 0.30 | 0.29 | 29% | 20% | 0.54 | 0.019 | 13.0 |
| 0-2 days | Rules (config) | 270 | 0.29 | 0.37 | 32% | 0% | 0.48 | — | 13.0 |
| 0-2 days | Spread only | 270 | 0.32 | 0.35 | 43% | 20% | 0.57 | — | 12.9 |
| 0-2 days | 538-style quality+importance | 270 | -0.09 | -0.06 | 26% | 40% | 0.40 | — | 13.9 |
| 0-2 days | Constant base rate | 270 | — | — | 21% | 20% | 0.50 | — | 13.7 |
| 0-2 days, closing line | **Fitted ridge** | 53 | 0.46 | 0.38 | 67% | — | — | 0.001 | 12.7 |
| 0-2 days, closing line | Rules (config) | 53 | 0.28 | 0.38 | 50% | — | — | — | 13.2 |
| 0-2 days, closing line | Spread only | 53 | 0.50 | 0.37 | 67% | — | — | — | 12.7 |
| 3-7 days | **Fitted ridge** | 270 | 0.27 | 0.23 | 32% | 20% | 0.53 | 0.019 | 13.1 |
| 3-7 days | Rules (config) | 270 | 0.26 | 0.28 | 24% | 0% | 0.59 | — | 13.2 |
| 3-7 days | Spread only | 270 | 0.28 | 0.27 | 32% | 20% | 0.55 | — | 13.1 |
| 3-7 days | 538-style quality+importance | 270 | -0.10 | -0.06 | 29% | 20% | 0.34 | — | 13.9 |
| 3-7 days | Constant base rate | 270 | — | — | 21% | 20% | 0.50 | — | 13.7 |
| 8-14 days | **Fitted ridge** | 270 | 0.26 | 0.24 | 29% | 20% | 0.57 | 0.019 | 13.1 |
| 8-14 days | Rules (config) | 270 | 0.27 | 0.31 | 20% | 0% | 0.60 | — | 13.2 |
| 8-14 days | Spread only | 270 | 0.27 | 0.27 | 29% | 20% | 0.57 | — | 13.1 |
| 8-14 days | 538-style quality+importance | 270 | -0.10 | -0.09 | 29% | 20% | 0.39 | — | 13.9 |
| 8-14 days | Constant base rate | 270 | — | — | 21% | 20% | 0.50 | — | 13.7 |

**Verdict (0-2 days, rules model):** falls short of spread-only on within-day correlation (0.37 vs 0.35) and top-decile precision (32% vs 43%). Closing line available for 20% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 205 | 3% | 2% |
| 5-10% | 65 | 7% | 2% |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 51.0 (median rating 52.2); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.45.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.117 |
| quality | -0.181 |
| importance | -0.014 |
| stakes | 0.163 |
| style | -0.187 |
| narrative | 0 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.386 |
| closeAbs | -8.063 |
| closeAbs2 | -20.753 |
| intercept | 55.13 |

</details>

## VROUWEN

Seasons 2023, 2024, 2025 · 392 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 0 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 260 | 0.29 | 0.19 | 26% | 17% | 0.71 | 0.023 | 14.1 |
| 0-2 days | Rules (config) | 260 | 0.19 | 0.13 | 39% | 33% | 0.74 | — | 14.2 |
| 0-2 days | Spread only | 260 | 0.30 | 0.22 | 30% | 17% | 0.72 | — | 14.1 |
| 0-2 days | 538-style quality+importance | 260 | 0.03 | 0.05 | 26% | 17% | 0.48 | — | 14.5 |
| 0-2 days | Constant base rate | 260 | — | — | 24% | 20% | 0.50 | — | 14.5 |
| 0-2 days, closing line | **Fitted ridge** | 71 | 0.28 | 0.15 | 25% | 0% | 0.78 | 0.027 | 16.2 |
| 0-2 days, closing line | Rules (config) | 71 | 0.04 | 0.17 | 63% | 50% | 0.53 | — | 16.6 |
| 0-2 days, closing line | Spread only | 71 | 0.26 | 0.20 | 25% | 0% | 0.75 | — | 16.3 |
| 3-7 days | **Fitted ridge** | 260 | 0.32 | 0.26 | 33% | 33% | 0.77 | 0.023 | 14.1 |
| 3-7 days | Rules (config) | 260 | 0.23 | 0.20 | 43% | 33% | 0.82 | — | 14.2 |
| 3-7 days | Spread only | 260 | 0.33 | 0.28 | 37% | 17% | 0.79 | — | 14.1 |
| 3-7 days | 538-style quality+importance | 260 | 0.04 | -0.01 | 27% | 17% | 0.48 | — | 14.5 |
| 3-7 days | Constant base rate | 260 | — | — | 24% | 20% | 0.50 | — | 14.5 |
| 8-14 days | **Fitted ridge** | 260 | 0.31 | 0.26 | 30% | 33% | 0.77 | 0.023 | 14.1 |
| 8-14 days | Rules (config) | 260 | 0.24 | 0.22 | 44% | 33% | 0.79 | — | 14.1 |
| 8-14 days | Spread only | 260 | 0.32 | 0.29 | 33% | 17% | 0.78 | — | 14.1 |
| 8-14 days | 538-style quality+importance | 260 | 0.03 | 0.02 | 30% | 33% | 0.48 | — | 14.5 |
| 8-14 days | Constant base rate | 260 | — | — | 24% | 20% | 0.50 | — | 14.5 |

**Verdict (0-2 days, rules model):** falls short of spread-only on within-day correlation (0.13 vs 0.22) and top-decile precision (39% vs 30%). Closing line available for 27% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 200 | 3% | 2% |
| 5-10% | 60 | 6% | 5% |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 50.9 (median rating 52.0); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.37.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.096 |
| quality | 0.167 |
| importance | -0.058 |
| stakes | 0 |
| style | -0.026 |
| narrative | 0 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.144 |
| closeAbs | -6.888 |
| closeAbs2 | -19.262 |
| intercept | 54.86 |

</details>

## UECL

Seasons 2023, 2024, 2025 · 447 games backfilled · tested on 2024, 2025 (trained only on earlier seasons) · 135 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 306 | 0.08 | 0.08 | 34% | 36% | 0.56 | 0.044 | 14.3 |
| 0-2 days | Rules (config) | 306 | 0.18 | 0.13 | 25% | 36% | 0.64 | — | 15.8 |
| 0-2 days | Spread only | 306 | 0.12 | 0.20 | 16% | 36% | 0.59 | — | 14.3 |
| 0-2 days | 538-style quality+importance | 306 | -0.11 | -0.05 | 13% | 7% | 0.36 | — | 14.5 |
| 0-2 days | Constant base rate | 306 | — | — | 23% | 20% | 0.50 | — | 14.3 |
| 0-2 days, closing line | **Fitted ridge** | 81 | 0.15 | 0.20 | 22% | 25% | 0.57 | 0.048 | 16.5 |
| 0-2 days, closing line | Rules (config) | 81 | 0.05 | 0.03 | 20% | 25% | 0.46 | — | 20.1 |
| 0-2 days, closing line | Spread only | 81 | 0.24 | 0.27 | 22% | 25% | 0.64 | — | 16.4 |
| 3-7 days | **Fitted ridge** | 306 | 0.01 | -0.01 | 34% | 29% | 0.48 | 0.044 | 14.3 |
| 3-7 days | Rules (config) | 306 | 0.15 | 0.05 | 28% | 29% | 0.63 | — | 16.4 |
| 3-7 days | Spread only | 306 | 0.04 | 0.10 | 16% | 43% | 0.51 | — | 14.3 |
| 3-7 days | 538-style quality+importance | 306 | -0.11 | -0.05 | 17% | 7% | 0.35 | — | 14.5 |
| 3-7 days | Constant base rate | 306 | — | — | 23% | 20% | 0.50 | — | 14.3 |
| 8-14 days | **Fitted ridge** | 306 | 0.03 | -0.02 | 31% | 21% | 0.53 | 0.044 | 14.3 |
| 8-14 days | Rules (config) | 306 | 0.15 | 0.06 | 27% | 29% | 0.61 | — | 16.4 |
| 8-14 days | Spread only | 306 | 0.04 | 0.13 | 19% | 29% | 0.54 | — | 14.3 |
| 8-14 days | 538-style quality+importance | 306 | -0.02 | -0.03 | 14% | 21% | 0.47 | — | 14.4 |
| 8-14 days | Constant base rate | 306 | — | — | 23% | 20% | 0.50 | — | 14.3 |

**Verdict (0-2 days, rules model):** falls short of spread-only on within-day correlation (0.13 vs 0.20) and top-decile precision (25% vs 16%). Closing line available for 26% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 274 | 3% | 4% |
| 5-10% | 32 | 7% | 6% |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 48.9 (median rating 51.0), playoff 53.5 (median 55.7); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.15.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.09 |
| quality | 0.174 |
| importance | -0.018 |
| stakes | -0.017 |
| style | -0.103 |
| narrative | 0 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.894 |
| closeAbs | -3.775 |
| closeAbs2 | -12.739 |
| intercept | 52.41 |

</details>

## MLS

Seasons 2024, 2025, 2026 · 1593 games backfilled · tested on 2025, 2026 (trained only on earlier seasons) · 78 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 1071 | 0.06 | 0.09 | 29% | 22% | 0.57 | 0.029 | 14.2 |
| 0-2 days | Rules (config) | 1071 | 0.09 | 0.08 | 28% | 38% | 0.59 | — | 15.1 |
| 0-2 days | Spread only | 1071 | 0.06 | 0.10 | 17% | 19% | 0.59 | — | 14.2 |
| 0-2 days | 538-style quality+importance | 1071 | -0.03 | -0.03 | 24% | 22% | 0.53 | — | 14.3 |
| 0-2 days | Constant base rate | 1071 | — | — | 23% | 20% | 0.50 | — | 14.2 |
| 0-2 days, closing line | **Fitted ridge** | 531 | 0.15 | 0.17 | 30% | 7% | 0.50 | 0.028 | 15.2 |
| 0-2 days, closing line | Rules (config) | 531 | 0.12 | 0.10 | 28% | 33% | 0.56 | — | 15.7 |
| 0-2 days, closing line | Spread only | 531 | 0.16 | 0.18 | 18% | 13% | 0.58 | — | 15.1 |
| 3-7 days | **Fitted ridge** | 1071 | 0.05 | 0.06 | 30% | 25% | 0.56 | 0.029 | 14.3 |
| 3-7 days | Rules (config) | 1071 | 0.07 | 0.06 | 28% | 28% | 0.58 | — | 14.9 |
| 3-7 days | Spread only | 1071 | 0.05 | 0.06 | 22% | 22% | 0.57 | — | 14.2 |
| 3-7 days | 538-style quality+importance | 1071 | -0.03 | -0.02 | 26% | 19% | 0.51 | — | 14.3 |
| 3-7 days | Constant base rate | 1071 | — | — | 23% | 20% | 0.50 | — | 14.2 |
| 8-14 days | **Fitted ridge** | 1071 | 0.05 | 0.08 | 32% | 31% | 0.58 | 0.029 | 14.3 |
| 8-14 days | Rules (config) | 1071 | 0.06 | 0.05 | 30% | 25% | 0.57 | — | 14.9 |
| 8-14 days | Spread only | 1071 | 0.05 | 0.06 | 29% | 28% | 0.59 | — | 14.2 |
| 8-14 days | 538-style quality+importance | 1071 | -0.02 | 0.02 | 25% | 25% | 0.54 | — | 14.3 |
| 8-14 days | Constant base rate | 1071 | — | — | 23% | 20% | 0.50 | — | 14.2 |

**Verdict (0-2 days, rules model):** falls short of spread-only on within-day correlation (0.08 vs 0.10) and top-decile precision (28% vs 17%). Closing line available for 50% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 1061 | 3% | 3% |
| 5-10% | 9 | 6% | 0% |
| 10-15% | 1 | 11% | 0% |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 50.4 (median rating 51.9), playoff 52.0 (median 54.5); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.19.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.054 |
| quality | 0.033 |
| importance | 0.004 |
| stakes | 0.073 |
| style | -0.11 |
| narrative | 0.317 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.095 |
| closeAbs | -3.498 |
| closeAbs2 | -12.528 |
| intercept | 52.6 |

</details>

## NWSL

Seasons 2024, 2025, 2026 · 625 games backfilled · tested on 2025, 2026 (trained only on earlier seasons) · 21 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 436 | -0.05 | -0.01 | 30% | 13% | 0.36 | 0.038 | 14.9 |
| 0-2 days | Rules (config) | 436 | 0.09 | 0.15 | 31% | 13% | 0.56 | — | 15.5 |
| 0-2 days | Spread only | 436 | -0.06 | 0.12 | 23% | 6% | 0.38 | — | 14.9 |
| 0-2 days | 538-style quality+importance | 436 | -0.07 | 0.08 | 24% | 19% | 0.46 | — | 14.9 |
| 0-2 days | Constant base rate | 436 | — | — | 25% | 20% | 0.50 | — | 14.9 |
| 0-2 days, closing line | **Fitted ridge** | 244 | 0.04 | -0.00 | 20% | 0% | 0.26 | 0.030 | 15.2 |
| 0-2 days, closing line | Rules (config) | 244 | 0.15 | 0.26 | 24% | 0% | 0.55 | — | 15.8 |
| 0-2 days, closing line | Spread only | 244 | 0.16 | 0.35 | 32% | 14% | 0.54 | — | 15.3 |
| 3-7 days | **Fitted ridge** | 436 | -0.07 | -0.09 | 30% | 13% | 0.35 | 0.038 | 14.9 |
| 3-7 days | Rules (config) | 436 | 0.07 | 0.05 | 36% | 13% | 0.57 | — | 15.5 |
| 3-7 days | Spread only | 436 | -0.08 | 0.04 | 18% | 13% | 0.37 | — | 14.9 |
| 3-7 days | 538-style quality+importance | 436 | -0.08 | 0.11 | 27% | 19% | 0.45 | — | 14.9 |
| 3-7 days | Constant base rate | 436 | — | — | 25% | 20% | 0.50 | — | 14.9 |
| 8-14 days | **Fitted ridge** | 436 | -0.08 | -0.04 | 30% | 6% | 0.35 | 0.038 | 14.9 |
| 8-14 days | Rules (config) | 436 | 0.08 | 0.15 | 35% | 6% | 0.61 | — | 15.4 |
| 8-14 days | Spread only | 436 | -0.07 | 0.09 | 20% | 6% | 0.36 | — | 14.9 |
| 8-14 days | 538-style quality+importance | 436 | -0.09 | 0.10 | 26% | 31% | 0.47 | — | 14.9 |
| 8-14 days | Constant base rate | 436 | — | — | 25% | 20% | 0.50 | — | 14.9 |

**Verdict (0-2 days, rules model):** clearly beats spread-only on within-day correlation (0.15 vs 0.12) and top-decile precision (31% vs 23%). Closing line available for 56% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 418 | 2% | 4% |
| 5-10% | 4 | 6% | 0% |
| 10-15% | 3 | 12% | 33% |
| 15-20% | 3 | 16% | 0% |
| 20-30% | 5 | 24% | 0% |
| 30-100% | 3 | 41% | 0% |

Model in use: **rules**. Base rate regular 50.2 (median rating 51.8), playoff 57.8 (median 60.5); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.22.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0.028 |
| quality | 0.029 |
| importance | 0.052 |
| stakes | 0.298 |
| style | 0.069 |
| narrative | 0.229 |
| availability | 0 |
| matchup | 0 |
| weather | 0 |
| total | -0.412 |
| closeAbs | -2.224 |
| closeAbs2 | -11.458 |
| intercept | 52.27 |

</details>

## F1

Seasons 2023, 2024, 2025, 2026 · 92 games backfilled · tested on 2024, 2025, 2026 (trained only on earlier seasons) · 0 playoff games.

| Horizon | Model | n | Spearman | Within-day ρ | Top-10% ≥65 | Great recall (top 20%) | AUC Great vs Dull | Brier P(Great) | MAE |
|---|---|---|---|---|---|---|---|---|---|
| 0-2 days | **Fitted ridge** | 70 | 0.02 | -0.05 | 33% | 20% | 0.58 | 0.071 | 15.4 |
| 0-2 days | Rules (config) | 70 | -0.02 | -0.06 | 33% | 20% | 0.46 | — | 15.6 |
| 0-2 days | Spread only | 70 | -0.01 | — | 31% | 100% | 0.63 | — | 15.3 |
| 0-2 days | 538-style quality+importance | 70 | 0.14 | 0.19 | 33% | 0% | 0.60 | — | 15.2 |
| 0-2 days | Constant base rate | 70 | — | — | 31% | 20% | 0.50 | — | 15.4 |
| 3-7 days | **Fitted ridge** | 70 | 0.02 | -0.04 | 33% | 0% | 0.57 | 0.071 | 15.4 |
| 3-7 days | Rules (config) | 70 | 0.00 | 0.02 | 18% | 0% | 0.49 | — | 15.4 |
| 3-7 days | Spread only | 70 | -0.01 | — | 31% | 100% | 0.63 | — | 15.3 |
| 3-7 days | 538-style quality+importance | 70 | 0.14 | 0.19 | 33% | 0% | 0.60 | — | 15.2 |
| 3-7 days | Constant base rate | 70 | — | — | 31% | 20% | 0.50 | — | 15.4 |
| 8-14 days | **Fitted ridge** | 70 | 0.02 | -0.04 | 33% | 0% | 0.57 | 0.071 | 15.4 |
| 8-14 days | Rules (config) | 70 | 0.00 | 0.02 | 18% | 0% | 0.49 | — | 15.4 |
| 8-14 days | Spread only | 70 | -0.01 | — | 31% | 100% | 0.63 | — | 15.3 |
| 8-14 days | 538-style quality+importance | 70 | 0.14 | 0.19 | 33% | 0% | 0.60 | — | 15.2 |
| 8-14 days | Constant base rate | 70 | — | — | 31% | 20% | 0.50 | — | 15.4 |

**Verdict (0-2 days, rules model):** has no spread-only baseline (no lines or ratings to derive one) on within-day correlation (-0.06 vs —) and top-decile precision (33% vs 31%). Closing line available for 0% of test games.

P(Great) calibration (0-2 days, fitted):

| Predicted | n | Mean predicted | Observed |
|---|---|---|---|
| 0-5% | 65 | 3% | 8% |
| 5-10% | 5 | 5% | 0% |
| 10-15% | 0 | — | — |
| 15-20% | 0 | — | — |
| 20-30% | 0 | — | — |
| 30-100% | 0 | — | — |

Model in use: **rules**. Base rate regular 51.5 (median rating 52.1); bases are the medians minus the rule terms' average contribution, so typical stakes aren't counted twice. Rules k supported by the data: 0.43.

<details><summary>Fitted coefficients (points per unit)</summary>

| Feature | Coef |
|---|---|
| closeness | 0 |
| quality | 0.292 |
| importance | 0 |
| stakes | -0.815 |
| style | 0 |
| narrative | -0.116 |
| availability | 0 |
| matchup | 0.016 |
| weather | 0 |
| total | 0 |
| closeAbs | 0 |
| closeAbs2 | 0 |
| intercept | 54.16 |

</details>
