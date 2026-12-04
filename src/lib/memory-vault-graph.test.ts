import { describe, expect, it } from 'vitest';
import { compileGraphGame } from '@chain-protocol/casino-sdk/graph-engine';
import game from '../../title.ts';
import {
  VAULT_CONFIGURATIONS,
  DIFFICULTIES,
  TARGET_MULTIPLIERS,
} from '../../game-config.ts';

describe('The Memory Vault graph', () => {
  it('compiles all difficulty and target configurations', () => {
    const { derived } = compileGraphGame(game);
    expect(VAULT_CONFIGURATIONS).toHaveLength(20);
    expect(derived.configurations).toHaveLength(20);
    expect(DIFFICULTIES).toHaveLength(4);
    expect(TARGET_MULTIPLIERS).toEqual([2, 5, 10, 20, 50]);
  });

  it('keeps every derived RTP below the Chain approval ceiling', () => {
    const { derived } = compileGraphGame(game);
    for (const figures of derived.configurations) {
      const rtpPercent = Number(figures.rtpWad) / 1e16;
      expect(rtpPercent).toBeGreaterThan(0);
      expect(rtpPercent).toBeLessThanOrEqual(95.01);
    }
  });

  it('uses distinct real probabilities and reaches each selected target', () => {
    const easy2 = VAULT_CONFIGURATIONS[0];
    const hard2 = VAULT_CONFIGURATIONS[10];
    const nightmare50 = VAULT_CONFIGURATIONS[19];

    expect(easy2.safeWeights[0] / easy2.totalWeight).toBe(2 / 6);
    expect(hard2.safeWeights[0] / hard2.totalWeight).toBe(1 / 6);
    expect(nightmare50.payoutUnits[nightmare50.levels]).toBe(5000);
  });
});
