# The Memory Vault

The Memory Vault is a multi-stage casino game for the Chain.wtf Casino SDK. Players choose a difficulty, a target multiplier and a wager, then select among six sealed vault doors. Chain's graph engine resolves each selection using its randomness provider. After a safe result, the player may continue or cash out.

## Game rules

- Six vault choices are presented at every stage. A choice does not influence the random result; all six actions have the same probability distribution.
- Difficulty changes the actual on-chain graph configuration:
  - **Easy:** 2 safe outcomes in 6 at each stage.
  - **Normal:** 2 safe outcomes in 6 for the first two stages, then 1 in 6.
  - **Hard:** 1 safe outcome in 6 at each stage.
  - **Nightmare:** 1 safe outcome in 8 at each stage.
- Target options are 2Ã—, 5Ã—, 10Ã—, 20Ã— and 50Ã—. The selected target determines the number of safe stages needed to reach that payout for the chosen difficulty.
- There is no cash-out at the opening decision. After the first safe vault, the player can cash out at the displayed current multiplier or continue.
- Cash-out values are derived from the cumulative probability of reaching that stage and capped so every cash-out point has a theoretical return no greater than 95% before platform fees. The graph compiler remains the authority for the deployed RTP and maximum payout.
- A failed vault pays zero. Reaching the selected target settles at the selected target multiplier.

The configuration table is shared by the frontend and `title.ts`, so the controls select the matching graph root through `encodePlainGameData(configurationIndex)`. The frontend never generates outcomes or calculates settlement; Chain's graph engine does both.

## Development

Install dependencies with Node.js 22.19 or later:

```sh
npm ci
npm run check-types
npm test
npm run build
```

Run the frontend and simulator in separate terminals:

```sh
npm run dev
npm run simulator
```

Open the simulator URL printed by `npm run simulator`. Keep both terminals open while testing.

## Project structure

- `title.ts` â€” Chain Graph Engine state machine and all 20 difficulty/target configurations.
- `game-config.ts` â€” shared configuration definitions and cash-out mathematics.
- `deployment.ts` â€” Graph Engine deployment declaration.
- `src/App.tsx` â€” Chain guest frontend, settings, session actions and results.
- `src/styles.css` â€” responsive black-and-gold game interface.
- `src/assets/vault-door.webp` â€” compact vault-door artwork used by the six selection cards.
- `public/game.manifest.json` â€” Chain game manifest.
- `src/lib/memory-vault-graph.test.ts` â€” graph compilation and payout-bound checks.

## Fairness and review notes

The selected vault number is a player choice, not a prediction or a hidden winning position. Every vault action at a given stage leads to the same Chain chance node. The graph's derived configuration figures are the source of truth for RTP and maximum payout. Re-run the tests and review the simulator after any change to `game-config.ts` or `title.ts`.

No private keys, wallet secrets or API credentials belong in this repository. The Chain host owns wallet connections and transaction signing; the iframe communicates through the Casino SDK guest bridge.
