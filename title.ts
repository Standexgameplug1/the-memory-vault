import type {
  GraphGameDefinition,
  NodeSpec,
} from '@chain-protocol/casino-sdk/graph-engine';

import {
  DIFFICULTIES,
  TARGET_MULTIPLIERS,
  VAULT_CONFIGURATIONS,
  getConfigurationByIndex,
  type DifficultyId,
  type TargetMultiplier,
} from './game-config.ts';

export const LABEL = {
  cashOut: 0,
  box1: 1,
  box2: 2,
  box3: 3,
  box4: 4,
  box5: 5,
  box6: 6,
  safe: 100,
  empty: 101,
} as const;

const BOX_LABELS = [
  LABEL.box1,
  LABEL.box2,
  LABEL.box3,
  LABEL.box4,
  LABEL.box5,
  LABEL.box6,
];

type State =
  | {
      type: 'vault';
      level: number;
      configuration: number;
    }
  | {
      type: 'resolve';
      level: number;
      selectedBox: number;
      configuration: number;
    }
  | {
      type: 'cashOut';
      prize: number;
    }
  | {
      type: 'won';
      prize: number;
    }
  | {
      type: 'lost';
    };

export const configurationIndex = (
  difficulty: DifficultyId,
  target: TargetMultiplier,
): number => {
  const difficultyIndex = DIFFICULTIES.findIndex(
    item => item.id === difficulty,
  );
  const targetIndex = TARGET_MULTIPLIERS.indexOf(target);

  if (difficultyIndex < 0 || targetIndex < 0) {
    throw new RangeError(
      `Unknown Memory Vault configuration: ${difficulty}/${target}`,
    );
  }

  return difficultyIndex * TARGET_MULTIPLIERS.length + targetIndex;
};

export const CONFIGURATIONS = VAULT_CONFIGURATIONS.map(configuration => ({
  configuration: configuration.index,
  difficulty: configuration.difficulty,
  target: configuration.target,
}));

const roots: State[] = VAULT_CONFIGURATIONS.map(configuration => ({
  type: 'vault',
  level: 1,
  configuration: configuration.index,
}));

const game: GraphGameDefinition<State> = {
  prizeDenominator: 100,
  roots,

  key: state => JSON.stringify(state),

  expand: (state): NodeSpec<State> => {
    if (state.type === 'vault') {
      const configuration = getConfigurationByIndex(
        state.configuration,
      );

      const actions: {
        state: State;
        label: number;
      }[] = [];

      // Cash-out is available only after at least one successful vault.
      // The final successful vault settles automatically at the target.
      if (state.level > 1) {
        actions.push({
          state: {
            type: 'cashOut',
            prize: configuration.payoutUnits[state.level - 1],
          },
          label: LABEL.cashOut,
        });
      }

      actions.push(
        ...BOX_LABELS.map((label, index) => ({
          state: {
            type: 'resolve' as const,
            level: state.level,
            selectedBox: index + 1,
            configuration: state.configuration,
          },
          label,
        })),
      );

      return {
        kind: 'decision',
        actions,
      };
    }

    if (state.type === 'resolve') {
      const configuration = getConfigurationByIndex(
        state.configuration,
      );

      const safeWeight =
        configuration.safeWeights[state.level - 1];

      const losingWeight =
        configuration.totalWeight - safeWeight;

      const safeState: State =
        state.level < configuration.levels
          ? {
              type: 'vault',
              level: state.level + 1,
              configuration: state.configuration,
            }
          : {
              type: 'won',
              prize: configuration.target * 100,
            };

      return {
        kind: 'chance',
        outcomes: [
          {
            state: safeState,
            weight: safeWeight,
            label: LABEL.safe,
          },
          {
            state: { type: 'lost' },
            weight: losingWeight,
            label: LABEL.empty,
          },
        ],
      };
    }

    if (state.type === 'cashOut' || state.type === 'won') {
      return {
        kind: 'terminal',
        prize: state.prize,
      };
    }

    return {
      kind: 'terminal',
      prize: 0,
    };
  },
};

export default game;