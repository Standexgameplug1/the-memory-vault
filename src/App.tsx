
import { useEffect, useMemo, useState } from 'react';
import {
  connectGameToHost,
  type GuestApi,
  type HostApi,
  type HostSnapshot,
} from '@chain-protocol/casino-sdk/guest';
import {
  encodeAbiParameters,
  formatUnits,
  parseUnits,
} from 'viem';
import {
  encodePlainGameData,
} from '@chain-protocol/casino-sdk/graph-engine';
import {
  getVaultConfiguration,
  TARGET_MULTIPLIERS,
  type DifficultyId,
  type TargetMultiplier,
} from '../game-config.ts';
import './styles.css';

const BOXES = [1, 2, 3, 4, 5, 6] as const;
const ACTION_CASH_OUT = 0;

const DIFFICULTIES = {
  easy: {
    name: 'Easy',
    icon: '◈',
    description: '2 safe outcomes in 6',
    tone: 'easy',
  },
  normal: {
    name: 'Normal',
    icon: '◆',
    description: '2 safe early, then 1 in 6',
    tone: 'normal',
  },
  hard: {
    name: 'Hard',
    icon: '▲',
    description: '1 safe outcome in 6',
    tone: 'hard',
  },
  nightmare: {
    name: 'Nightmare',
    icon: '✦',
    description: '1 safe outcome in 8',
    tone: 'nightmare',
  },
} as const;

const TARGETS = TARGET_MULTIPLIERS;
type Target = TargetMultiplier;

function App() {
  const [hostApi, setHostApi] = useState<HostApi | null>(null);
  const [snapshot, setSnapshot] = useState<HostSnapshot | null>(null);

  const [screen, setScreen] = useState<'setup' | 'game' | 'result'>('setup');
  const [difficulty, setDifficulty] = useState<DifficultyId>('normal');
  const [target, setTarget] = useState<Target>(10);
  const [wagerInput, setWagerInput] = useState('1');

  const [activeSessionKey, setActiveSessionKey] = useState<string | null>(null);
  const [level, setLevel] = useState(1);
  const [selectedBox, setSelectedBox] = useState<number | null>(null);
  const [lastChoice, setLastChoice] = useState<number | null>(null);

  const [message, setMessage] = useState('Choose your difficulty and target.');
  const [result, setResult] = useState<
    'safe' | 'empty' | 'win' | 'cashout' | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [maxWager, setMaxWager] = useState<string | null>(null);

  const configuration = getVaultConfiguration(difficulty, target);
  const levels = configuration.levels;

  const gameData = useMemo(
    () => encodePlainGameData(configuration.index),
    [configuration.index],
  );

  useEffect(() => {
    let mounted = true;

    const guestMethods: GuestApi = {
      async setState(nextSnapshot) {
        if (mounted) {
          setSnapshot(nextSnapshot);
        }
      },
    };

    const connection = connectGameToHost(guestMethods);

    void connection.promise
      .then(parent => {
        if (mounted) {
          setHostApi(parent);
        }
      })
      .catch(() => {
        if (mounted) {
          setError('Unable to connect to the Chain casino host.');
        }
      });

    return () => {
      mounted = false;
      connection.destroy();
    };
  }, []);

  useEffect(() => {
    if (!hostApi) return;

    let cancelled = false;

    const loadMaxWager = async () => {
      try {
        const answer = await hostApi.getMaxWager({ gameData });

        if (cancelled) return;

        setMaxWager(
          answer.kind === 'limit' ? answer.maxWager : null,
        );
      } catch {
        if (!cancelled) {
          setMaxWager(null);
        }
      }
    };

    void loadMaxWager();

    return () => {
      cancelled = true;
    };
  }, [hostApi, gameData]);

  useEffect(() => {
    if (!hostApi?.reportContentSize) return;

    void hostApi.reportContentSize({ minHeight: 900 });
  }, [hostApi]);

  const activeSession = snapshot?.sessions.items.find(
    session => session.sessionKey === activeSessionKey,
  );

  const walletReady = snapshot?.wallet.status === 'ready';
  const tokenDecimals = snapshot?.token.decimals ?? 6;
  const tokenSymbol = snapshot?.token.symbol ?? 'TOKEN';

  const wagerBaseUnits = useMemo(() => {
    try {
      if (!wagerInput.trim()) return null;

      return parseUnits(wagerInput, tokenDecimals).toString();
    } catch {
      return null;
    }
  }, [wagerInput, tokenDecimals]);

  const wagerTooHigh =
    maxWager !== null &&
    wagerBaseUnits !== null &&
    BigInt(wagerBaseUnits) > BigInt(maxWager);

  const currentMultiplier =
    (configuration.payoutUnits[level - 1] ?? 0) / 100;

  const nextMultiplier =
    level < levels
      ? configuration.payoutUnits[level] / 100
      : target;

  useEffect(() => {
    if (!activeSession) return;

    const phase = activeSession.phaseName;

    if (phase === 'WAITING_RANDOMNESS') {
      setMessage('Chain is deciding what is behind the vault...');
      return;
    }

    if (
      phase === 'WAITING_PLAYER_ACTION' &&
      selectedBox !== null &&
      busy
    ) {
      setResult('safe');
      setLastChoice(selectedBox);

      if (level < levels) {
        setLevel(current => current + 1);
        setMessage('VAULT CLEARED — the path continues.');
      } else {
        setMessage('FINAL VAULT CLEARED — target reached.');
      }

      setSelectedBox(null);
      setBusy(false);
      return;
    }

    if (
      phase === 'WAITING_PLAYER_ACTION' &&
      selectedBox === null &&
      busy
    ) {
      setBusy(false);
      setMessage(
        level > 1
          ? 'Vault cleared. Continue or secure your escape.'
          : 'Choose one of the six vaults.',
      );
      return;
    }

    if (phase === 'SETTLED') {
      const payout = activeSession.payout ?? '0';

      if (BigInt(payout) > 0n) {
        const wasVaultChoice =
          selectedBox !== null || lastChoice !== null;

        setResult(wasVaultChoice ? 'win' : 'cashout');

        setMessage(
          wasVaultChoice
            ? 'VAULT CLEARED — winnings secured.'
            : 'CASHED OUT — winnings secured.',
        );

        void hostApi?.revealOutcome({
          sessionId: activeSession.sessionId,
        });
      } else {
        setResult('empty');
        setMessage('EMPTY VAULT — the run is over.');
      }

      setBusy(false);
      setScreen('result');
    }
  }, [
    activeSession,
    selectedBox,
    lastChoice,
    busy,
    level,
    levels,
    hostApi,
  ]);

  const openRound = async () => {
    if (!hostApi || !snapshot) return;

    setError('');
    setResult(null);
    setSelectedBox(null);
    setLastChoice(null);
    setLevel(1);
    setMessage('Opening the vault...');
    setBusy(true);
    setScreen('game');

    if (!walletReady) {
      setBusy(false);
      setError('Wallet is not ready.');
      setScreen('setup');
      return;
    }

    if (
      wagerBaseUnits === null ||
      BigInt(wagerBaseUnits) <= 0n
    ) {
      setBusy(false);
      setError('Enter a valid wager.');
      setScreen('setup');
      return;
    }

    if (wagerTooHigh) {
      setBusy(false);
      setError(
        `Maximum wager is ${formatUnits(
          BigInt(maxWager!),
          tokenDecimals,
        )} ${tokenSymbol}.`,
      );
      setScreen('setup');
      return;
    }

    try {
      const { sessionKey } = await hostApi.openSession({
        wager: wagerBaseUnits,
        gameData,
      });

      setActiveSessionKey(sessionKey);
    } catch (err) {
      setBusy(false);
      setScreen('setup');
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to open the vault session.',
      );
      setMessage('Check your setup and try again.');
    }
  };

  // Correct Chain graph action index:
  // Level 1: vault choices occupy indexes 0–5.
  // Later levels: cash-out is index 0; vault choices occupy indexes 1–6.
  const chooseBox = async (box: number) => {
    if (!hostApi || !activeSession || busy) return;

    if (activeSession.phaseName !== 'WAITING_PLAYER_ACTION') {
      return;
    }

    if (!BOXES.includes(box as (typeof BOXES)[number])) {
      return;
    }

    const actionIndex = box - 1 + (level > 1 ? 1 : 0);

    setError('');
    setResult(null);
    setSelectedBox(box);
    setLastChoice(box);
    setBusy(true);
    setMessage('CHOICE LOCKED — waiting for Chain randomness...');

    try {
      await hostApi.submitAction({
        sessionId: activeSession.sessionId,
        actionData: encodeAbiParameters(
          [{ type: 'uint256' }],
          [BigInt(actionIndex)],
        ),
      });
    } catch (err) {
      setBusy(false);
      setSelectedBox(null);
      setLastChoice(null);

      setError(
        err instanceof Error
          ? err.message
          : 'The vault choice failed.',
      );

      setMessage('Choose another vault.');
    }
  };

  const cashOut = async () => {
    if (!hostApi || !activeSession || busy || level <= 1) {
      return;
    }

    if (activeSession.phaseName !== 'WAITING_PLAYER_ACTION') {
      return;
    }

    setError('');
    setBusy(true);
    setSelectedBox(null);
    setLastChoice(null);
    setMessage('SECURING YOUR ESCAPE...');

    try {
      await hostApi.submitAction({
        sessionId: activeSession.sessionId,
        actionData: encodeAbiParameters(
          [{ type: 'uint256' }],
          [BigInt(ACTION_CASH_OUT)],
        ),
      });
    } catch (err) {
      setBusy(false);

      setError(
        err instanceof Error
          ? err.message
          : 'Cash-out failed.',
      );

      setMessage('Choose a vault or cash out.');
    }
  };

  const newRound = () => {
    setActiveSessionKey(null);
    setLevel(1);
    setSelectedBox(null);
    setLastChoice(null);
    setResult(null);
    setBusy(false);
    setError('');
    setMessage('Choose your difficulty and target.');
    setScreen('setup');
  };

  if (!hostApi || !snapshot) {
    return (
      <main className="mv-app mv-loading">
        <div className="mv-loading-card">
          <div className="mv-emblem">MV</div>
          <p className="eyebrow">CHAIN CASINO</p>
          <h1>THE MEMORY VAULT</h1>
          <div className="mv-loader" />
          <p>Connecting to the vault...</p>
        </div>
      </main>
    );
  }

  if (screen === 'setup') {
    return (
      <main className="mv-app">
        <div className="mv-atmosphere" />

        <header className="mv-header">
          <div className="mv-brand">
            <div className="mv-emblem">MV</div>
            <div>
              <p className="eyebrow">THE FORBIDDEN PROTOCOL</p>
              <h1>THE MEMORY VAULT</h1>
            </div>
          </div>
          <div className="mv-status"><span /> READY</div>
        </header>

        <section className="mv-hero">
          <div className="mv-hero-copy">
            <p className="eyebrow">ENTER THE VAULT</p>
            <h2>REMEMBER. RISK. ESCAPE.</h2>
            <p>
              Pick your risk profile. Choose your target. Then trust your
              memory — six sealed vaults, one path forward.
            </p>
          </div>

          <div className="mv-hero-mark">
            <div className="mv-ring mv-ring-large">
              <span>?</span>
            </div>
            <small>CHAIN<br />RANDOMNESS</small>
          </div>
        </section>

        <section className="mv-setup-card">
          <div className="mv-section-head">
            <div>
              <span className="step">01</span>
              <div>
                <p className="eyebrow">DIFFICULTY</p>
                <h3>Choose your risk</h3>
              </div>
            </div>
            <span className="selection-badge">
              {DIFFICULTIES[difficulty].name}
            </span>
          </div>

          <div className="difficulty-grid">
            {(Object.keys(DIFFICULTIES) as DifficultyId[]).map(id => {
              const item = DIFFICULTIES[id];
              const difficultyConfiguration =
                getVaultConfiguration(id, target);

              return (
                <button
                  key={id}
                  className={`difficulty-card ${
                    difficulty === id ? 'active' : ''
                  } ${item.tone}`}
                  onClick={() => setDifficulty(id)}
                  type="button"
                >
                  <span className="difficulty-icon">{item.icon}</span>
                  <span className="difficulty-name">{item.name}</span>
                  <span className="difficulty-description">
                    {item.description}
                  </span>
                  <span className="difficulty-levels">
                    {difficultyConfiguration.levels} vault levels
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mv-section-head target-head">
            <div>
              <span className="step">02</span>
              <div>
                <p className="eyebrow">TARGET</p>
                <h3>How far will you go?</h3>
              </div>
            </div>
            <span className="selection-badge gold">{target}×</span>
          </div>

          <div className="target-grid">
            {TARGETS.map(value => (
              <button
                key={value}
                className={`target-card ${
                  target === value ? 'active' : ''
                }`}
                onClick={() => setTarget(value)}
                type="button"
              >
                <strong>{value}×</strong>
                <span>MAX ESCAPE</span>
              </button>
            ))}
          </div>

          <div className="wager-row">
            <div>
              <p className="eyebrow">03 • WAGER</p>
              <h3>Stake your vault entry</h3>
            </div>
            <div className="wager-control">
              <span>{tokenSymbol}</span>
              <input
                value={wagerInput}
                onChange={event => setWagerInput(event.target.value)}
                inputMode="decimal"
                aria-label="Wager"
              />
            </div>
          </div>

          <div className="setup-summary">
            <div>
              <span>Difficulty</span>
              <strong>{DIFFICULTIES[difficulty].name}</strong>
            </div>
            <div>
              <span>Target</span>
              <strong>{target}×</strong>
            </div>
            <div>
              <span>Levels</span>
              <strong>{levels}</strong>
            </div>
            <div>
              <span>Entry</span>
              <strong>{wagerInput || '0'} {tokenSymbol}</strong>
            </div>
          </div>

          {error && <div className="mv-error">{error}</div>}

          <button
            className="enter-button"
            onClick={() => void openRound()}
            disabled={busy || !walletReady}
            type="button"
          >
            <span>
              {busy ? 'OPENING VAULT...' : 'ENTER THE VAULT'}
              <small>
                {target}× target • {DIFFICULTIES[difficulty].name}
              </small>
            </span>
            <b>↗</b>
          </button>
        </section>

        <footer className="mv-footer">
          <span>CHAIN RANDOMNESS</span>
          <span>•</span>
          <span>PLAYER CHOICE</span>
          <span>•</span>
          <span>HOUSE EDGE 5%</span>
        </footer>
      </main>
    );
  }

  if (screen === 'result') {
    const won = result === 'win' || result === 'cashout';

    return (
      <main className={`mv-app result-screen ${won ? 'won' : 'lost'}`}>
        <div className="result-glow" />
        <div className="result-card">
          <div className="result-symbol">{won ? '◆' : '×'}</div>
          <p className="eyebrow">
            {won ? 'VAULT OUTCOME' : 'RUN TERMINATED'}
          </p>
          <h1>
            {won
              ? result === 'cashout'
                ? 'ESCAPE SECURED'
                : 'VAULT CLEARED'
              : 'EMPTY VAULT'}
          </h1>
          <div className="result-multiplier">
            {won
              ? `${
                  result === 'cashout'
                    ? currentMultiplier.toFixed(2)
                    : target.toFixed(2)
                }×`
              : '0×'}
          </div>
          <p>{message}</p>
          <div className="result-meta">
            <span>
              <small>DIFFICULTY</small>
              <b>{DIFFICULTIES[difficulty].name}</b>
            </span>
            <span>
              <small>TARGET</small>
              <b>{target}×</b>
            </span>
            <span>
              <small>LEVEL</small>
              <b>{level}/{levels}</b>
            </span>
          </div>
          <button
            className="enter-button"
            onClick={newRound}
            type="button"
          >
            <span>
              PLAY AGAIN
              <small>Choose a new vault run</small>
            </span>
            <b>↗</b>
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="mv-app game-screen">
      <div className="mv-atmosphere game-atmosphere" />

      <header className="mv-header">
        <div className="mv-brand">
          <div className="mv-emblem">MV</div>
          <div>
            <p className="eyebrow">THE FORBIDDEN PROTOCOL</p>
            <h1>THE MEMORY VAULT</h1>
          </div>
        </div>
        <div className="game-header-actions">
          <div className={`difficulty-pill ${difficulty}`}>
            {DIFFICULTIES[difficulty].name}
          </div>
          <div className="target-pill">{target}× TARGET</div>
        </div>
      </header>

      <section className="game-hud">
        <div className="hud-block">
          <span className="eyebrow">VAULT LEVEL</span>
          <strong>
            {level}<small>/{levels}</small>
          </strong>
        </div>
        <div className="progress-track">
          {Array.from({ length: levels }).map((_, index) => (
            <span
              key={index}
              className={index < level ? 'active' : ''}
            />
          ))}
        </div>
        <div className="hud-block align-right">
          <span className="eyebrow">CURRENT ESCAPE</span>
          <strong>
            {currentMultiplier > 0
              ? `${currentMultiplier.toFixed(2)}×`
              : '—'}
          </strong>
        </div>
      </section>

      <section className="game-stage">
        <div className="stage-copy">
          <p className="eyebrow">VAULT {level} • CHOOSE ONE</p>
          <h2>Which door remembers you?</h2>
          <p>
            One of six vaults is safe. The others are empty. Chain decides
            the outcome — you decide how far to push.
          </p>
        </div>

        <div className="vault-grid">
          {BOXES.map(box => {
            const isSelected = selectedBox === box;
            const isDisabled =
              busy ||
              !activeSession ||
              activeSession.phaseName !== 'WAITING_PLAYER_ACTION';

            return (
              <button
                key={box}
                className={`vault ${isSelected ? 'selected' : ''}`}
                onClick={() => void chooseBox(box)}
                disabled={isDisabled}
                type="button"
              >
                <span className="vault-top">
                  <i>VAULT</i>
                  <b>0{box}</b>
                </span>

                <span className="vault-door">
                  <span className="vault-ring">
                    <span className="vault-number">{box}</span>
                  </span>
                  <span className="vault-lock">◆</span>
                </span>

                <span className="vault-bottom">
                  <span>SEALED</span>
                  <i>CHOOSE</i>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="decision-bar">
        <div>
          <span className="eyebrow">NEXT ESCAPE</span>
          <strong>{nextMultiplier.toFixed(2)}×</strong>
        </div>
        <div className="decision-message">
          <span className={`live-dot ${busy ? 'busy' : ''}`} />
          <span>{busy ? 'CHAIN IS DECIDING...' : message}</span>
        </div>

        {level > 1 && (
          <button
            className="cashout-button"
            onClick={() => void cashOut()}
            disabled={
              busy ||
              !activeSession ||
              activeSession.phaseName !== 'WAITING_PLAYER_ACTION'
            }
            type="button"
          >
            CASH OUT <b>{currentMultiplier.toFixed(2)}×</b>
          </button>
        )}
      </section>

      {error && <div className="mv-error game-error">{error}</div>}

      <footer className="mv-footer">
        <span>{DIFFICULTIES[difficulty].name.toUpperCase()} MODE</span>
        <span>•</span>
        <span>{target}× MAX</span>
        <span>•</span>
        <span>CHAIN RANDOMNESS</span>
      </footer>
    </main>
  );
}

export default App;
