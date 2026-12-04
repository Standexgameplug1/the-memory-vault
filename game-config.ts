export const DIFFICULTIES = [
  {
    id: 'easy',
    label: 'Easy',
    totalWeight: 6,
    safeWeights: [2, 2, 2, 2, 2, 2],
  },
  {
    id: 'normal',
    label: 'Normal',
    totalWeight: 6,
    safeWeights: [2, 2, 1, 1, 1, 1],
  },
  {
    id: 'hard',
    label: 'Hard',
    totalWeight: 6,
    safeWeights: [1, 1, 1, 1, 1, 1],
  },
  {
    id: 'nightmare',
    label: 'Nightmare',
    totalWeight: 8,
    safeWeights: [1, 1, 1, 1, 1, 1],
  },
] as const;

export const TARGET_MULTIPLIERS = [2, 5, 10, 20, 50] as const;

export type DifficultyId = (typeof DIFFICULTIES)[number]['id'];
export type TargetMultiplier = (typeof TARGET_MULTIPLIERS)[number];

export type VaultConfiguration = {
  index: number;
  difficulty: DifficultyId;
  difficultyLabel: string;
  target: TargetMultiplier;
  totalWeight: number;
  safeWeights: number[];
  levels: number;
  payoutUnits: number[];
  survivalProbabilities: number[];
};

function buildConfiguration(
  difficultyIndex: number,
  targetIndex: number,
): VaultConfiguration {
  const difficulty = DIFFICULTIES[difficultyIndex];
  const target = TARGET_MULTIPLIERS[targetIndex];

  const survivalProbabilities = [1];
  const payoutUnits = [0];

  let survival = 1;
  let levels = 0;

  for (
    let stage = 1;
    stage <= difficulty.safeWeights.length;
    stage += 1
  ) {
    const safeWeight = difficulty.safeWeights[stage - 1];

    survival *= safeWeight / difficulty.totalWeight;
    survivalProbabilities.push(survival);

    // Maximum payout that keeps theoretical return at or below 95%.
    // Payouts are stored in hundredths of the original wager.
    const fairCapUnits = Math.floor((0.95 / survival) * 100 + 1e-8);
    const payout = Math.min(target * 100, fairCapUnits);

    payoutUnits.push(payout);

    if (payout >= target * 100) {
      levels = stage;
      break;
    }
  }

  if (levels === 0) {
    throw new Error(
      `Target ${target}x cannot be reached for ${difficulty.label}.`,
    );
  }

  return {
    index: difficultyIndex * TARGET_MULTIPLIERS.length + targetIndex,
    difficulty: difficulty.id,
    difficultyLabel: difficulty.label,
    target,
    totalWeight: difficulty.totalWeight,
    safeWeights: difficulty.safeWeights.slice(0, levels),
    levels,
    payoutUnits: payoutUnits.slice(0, levels + 1),
    survivalProbabilities: survivalProbabilities.slice(0, levels + 1),
  };
}

export const VAULT_CONFIGURATIONS: VaultConfiguration[] =
  DIFFICULTIES.flatMap((_, difficultyIndex) =>
    TARGET_MULTIPLIERS.map((__, targetIndex) =>
      buildConfiguration(difficultyIndex, targetIndex),
    ),
  );

export function getVaultConfiguration(
  difficulty: DifficultyId,
  target: TargetMultiplier,
): VaultConfiguration {
  const difficultyIndex = DIFFICULTIES.findIndex(
    item => item.id === difficulty,
  );
  const targetIndex = TARGET_MULTIPLIERS.indexOf(target);

  if (difficultyIndex < 0 || targetIndex < 0) {
    throw new RangeError(
      `Unknown Memory Vault configuration: ${difficulty}/${target}`,
    );
  }

  return VAULT_CONFIGURATIONS[
    difficultyIndex * TARGET_MULTIPLIERS.length + targetIndex
  ];
}

export function getConfigurationByIndex(
  index: number,
): VaultConfiguration {
  const configuration = VAULT_CONFIGURATIONS[index];

  if (!configuration) {
    throw new RangeError(
      `Unknown Memory Vault configuration: ${index}`,
    );
  }

  return configuration;
}

export function formatMultiplier(units: number): string {
  return `${(units / 100).toFixed(2)}×`;
}