# The Memory Vault — payout model

All payouts are multiples of the original wager. The graph uses `prizeDenominator: 100`, so a prize of 285 means 2.85× the wager.

At each safe stage, the displayed cash-out is:

`min(selected target, floor(0.95 / cumulative-safe-probability × 100) / 100)`

The graph uses integer weights. A player cannot cash out before the first successful vault. After each safe result, the next cash-out amount is available. The target stage settles automatically at the selected target.

| Difficulty | Safe weights per stage | Total draw weight |
|---|---|---:|
| Easy | 2, 2, 2, 2… | 6 |
| Normal | 2, 2, 1, 1… | 6 |
| Hard | 1, 1, 1, 1… | 6 |
| Nightmare | 1, 1, 1, 1… | 8 |

Every selectable vault action at the same stage leads to the same weighted chance node. The selected card number does not affect the odds.

## Theoretical return by configuration

These are the best cash-out returns implied by the shared configuration formula, before platform fees. The Chain graph compiler's derived configuration figures are authoritative and must be checked by the platform build.

| Difficulty | Target | Safe stages | Best theoretical RTP |
|---|---:|---:|---:|
| Easy | 2× | 1 | 66.67% |
| Easy | 5× | 2 | 95.00% |
| Easy | 10× | 3 | 95.00% |
| Easy | 20× | 3 | 95.00% |
| Easy | 50× | 4 | 95.00% |
| Normal | 2× | 1 | 66.67% |
| Normal | 5× | 2 | 95.00% |
| Normal | 10× | 3 | 95.00% |
| Normal | 20× | 3 | 95.00% |
| Normal | 50× | 3 | 95.00% |
| Hard | 2× | 1 | 33.33% |
| Hard | 5× | 1 | 83.33% |
| Hard | 10× | 2 | 95.00% |
| Hard | 20× | 2 | 95.00% |
| Hard | 50× | 3 | 95.00% |
| Nightmare | 2× | 1 | 25.00% |
| Nightmare | 5× | 1 | 62.50% |
| Nightmare | 10× | 2 | 95.00% |
| Nightmare | 20× | 2 | 95.00% |
| Nightmare | 50× | 2 | 95.00% |

The lower-return configurations are intentional: their selected target is reached before a 95% cash-out opportunity is available. Do not raise a payout or change a probability without recompiling the graph and reviewing all derived figures.
