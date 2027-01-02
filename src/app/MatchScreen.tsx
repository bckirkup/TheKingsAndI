import { useEffect, useMemo, useRef, useState } from 'react';

import type { Side } from '../chess';
import { createLozzaWorkerPort } from '../engine/workerLozza';
import { lineFor, narratorIntro, renderNotice } from '../narrative';
import type { NarrativePack } from '../narrative/packLoader';
import type {
  MatchResult,
  MatchRecord,
  OpponentArchetype,
  PieceIdentityRecord,
  StoredPieceState,
} from '../persistence';
import {
  MatchSession,
  type MatchSessionCheckpoint,
  type MatchSessionSnapshot,
} from '../orchestration/matchSession';
import { projectOwnRosterObservation } from '../orchestration/observation';
import { classifyMatchResult } from '../orchestration/terminalState';
import type { MatchEvent } from '../psychology';
import { activeLineup } from '../orchestration/rosterActions';
import { mergePlayerSquadAfterMatch } from './squadCareer';
import { ChessgroundBoard } from '../ui/board/ChessgroundBoard';
import { PieceOverlay } from '../ui/overlays/PieceOverlay';
import {
  parseThemeManifest,
  speechClearMs,
  themeManifestUrl,
  visibleSpeech,
  type StudioBoardState,
  type ThemeManifest,
  type ThemeSetId,
} from '../ui/themeSlice/contract';
import { loadCareerPack } from './worldPreference';
import { roleNoun, themeIdForWorld } from './worldChrome';
import { WorldChrome } from './WorldChromeBanner';
import { JuiceBoard } from '../ui/themeSlice/JuiceBoard';
import '../ui/themeSlice/themeSlice.css';
import {
  openingStudioSeed,
  studioFromMatch,
  type MatchStudioSeed,
} from './liveMatchStudio';
import {
  DesertionPanel,
  DialogueBubble,
  OverridePanel,
  QuietQuitPanel,
} from '../ui/panels/VerdictPanels';
import type { ChatLine } from '../ui/arena/model';
import { loadMatchView, saveMatchView, type MatchView } from './arenaMatch';
import { LiveArena } from './LiveArena';
import { RelationshipInspector } from '../ui/panels/RelationshipInspector';

function stripStoredStatus(
  piece: StoredPieceState,
): Omit<StoredPieceState, 'status'> {
  return Object.fromEntries(
    Object.entries(piece).filter(([key]) => key !== 'status'),
  ) as Omit<StoredPieceState, 'status'>;
}

function phaseLabel(
  phase: MatchSessionSnapshot['phase'],
  playerSide: Side,
  currentTurn: () => Side,
): string {
  if (phase === 'rout') return 'Rout — roster shattered';
  if (phase === 'succession_spectate') {
    return 'Dismissed — the King commands the remainder';
  }
  if (phase === 'game_over') return 'Match over';
  if (phase === 'awaiting_player') return 'Awaiting your decision';
  if (phase === 'thinking') return 'Consulting the pieces…';
  return currentTurn() === playerSide ? 'Your command' : 'Opponent moving…';
}

function useMatchSession(
  seed: number,
  initialRoster: readonly StoredPieceState[],
  initialLineup: readonly StoredPieceState[] | undefined,
  opponentArchetype: OpponentArchetype,
  rosterPreamble: readonly MatchEvent[],
  matchIndex: number,
  checkpoint: MatchSessionCheckpoint | undefined,
): {
  readonly snapshot: MatchSessionSnapshot;
  readonly session: MatchSession;
  readonly refresh: () => void;
} {
  const sessionRef = useRef<MatchSession | null>(null);
  sessionRef.current ??= new MatchSession({
    seed,
    engine: createLozzaWorkerPort(),
    journal: { match: matchIndex },
    initialRoster:
      initialLineup === undefined
        ? activeLineup(initialRoster)
        : initialLineup.map(stripStoredStatus),
    ...(initialLineup === undefined
      ? {}
      : {
          initialLineup: initialLineup.map(stripStoredStatus),
        }),
    opponentArchetype,
    rosterPreamble,
    ...(checkpoint === undefined ? {} : { checkpoint }),
  });
  const session = sessionRef.current;
  const [, setRevision] = useState(0);
  const refresh = (): void => setRevision((value) => value + 1);
  return { snapshot: session.snapshot(), session, refresh };
}

export interface MatchScreenProps {
  readonly seed?: number;
  readonly initialRoster?: readonly StoredPieceState[];
  readonly initialLineup?: readonly StoredPieceState[];
  readonly matchIndex?: number;
  readonly opponentArchetype?: OpponentArchetype;
  readonly rosterPreamble?: readonly MatchEvent[];
  readonly identities?: readonly PieceIdentityRecord[];
  readonly matches?: readonly MatchRecord[];
  readonly appointmentIndex?: number;
  readonly kingTauAbil?: number;
  /** Exhibition matches open in the arena and keep their own Leave control. */
  readonly exhibition?: boolean;
  readonly onExit?: () => void;
  /** When true, Leave lives in the session bar and is omitted from the board. */
  readonly chromeOwnsLeave?: boolean;
  readonly checkpoint?: MatchSessionCheckpoint;
  readonly initialLocalChat?: readonly ChatLine[];
  readonly onCheckpoint?: (checkpoint: MatchSessionCheckpoint) => void;
  readonly onLocalChat?: (lines: readonly ChatLine[]) => void;
  readonly onCanCheckpoint?: (canCheckpoint: boolean) => void;
  readonly onMatchFinished?: (input: {
    readonly events: MatchSessionSnapshot['events'];
    readonly rosterEnd: StoredPieceState[];
    readonly identities: readonly PieceIdentityRecord[];
    readonly result: MatchResult;
    readonly winScore: number;
    readonly engineAudit: MatchSessionSnapshot['engineAudit'];
    readonly engineDeterminismId: string;
    readonly journal: MatchSessionSnapshot['journal'];
  }) => void;
}

export function MatchScreen({
  seed = 42,
  initialRoster,
  initialLineup,
  matchIndex = 1,
  opponentArchetype = 'random',
  rosterPreamble = [],
  identities = [],
  matches = [],
  appointmentIndex = 1,
  kingTauAbil = 50,
  exhibition = false,
  onExit,
  chromeOwnsLeave = false,
  checkpoint,
  initialLocalChat = [],
  onCheckpoint,
  onLocalChat,
  onCanCheckpoint,
  onMatchFinished,
}: MatchScreenProps): JSX.Element {
  const packLoad = useMemo(() => {
    try {
      return { pack: loadCareerPack(), error: null };
    } catch (cause) {
      return {
        pack: null,
        error: cause instanceof Error ? cause.message : 'World pack failed.',
      };
    }
  }, []);
  const pack: NarrativePack | null = packLoad.pack;
  const worldId = pack?.worldId ?? 'military';
  const rosterForMatch = initialRoster ?? [];
  const { snapshot, session, refresh } = useMatchSession(
    seed,
    rosterForMatch,
    initialLineup,
    opponentArchetype,
    rosterPreamble,
    matchIndex,
    checkpoint,
  );
  const { board, roster, phase, pending, dialogueCue, playerSide } = snapshot;
  const [reported, setReported] = useState(false);
  const [arenaChat, setArenaChat] =
    useState<readonly ChatLine[]>(initialLocalChat);
  const [view, setView] = useState<MatchView>(() =>
    exhibition ? 'arena' : loadMatchView(),
  );
  const switchView = (next: MatchView): void => {
    setView(next);
    if (!exhibition) saveMatchView(next);
  };
  const leaveHandler =
    chromeOwnsLeave || onExit === undefined ? undefined : onExit;
  const themeId: ThemeSetId =
    pack === null ? 'military' : themeIdForWorld(pack.worldId);
  const [manifest, setManifest] = useState<ThemeManifest | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const opener =
    pack === null
      ? ''
      : narratorIntro({
          act: appointmentIndex,
          mandate: kingTauAbil,
          worldId: pack.worldId,
        });
  const studioSeed = useRef<MatchStudioSeed | null>(null);
  studioSeed.current ??= openingStudioSeed(
    playerSide,
    initialLineup?.map(stripStoredStatus),
  );

  useEffect(() => {
    void session.settleRestoredTurn().then(() => {
      refresh();
    });
  }, [session]);
  const reducedMotion = usePrefersReducedMotion();
  const speechBornAt = useRef(Date.now());
  const seenSpeech = useRef(0);
  const namePropsFor = (
    pieceId: string,
  ): { readonly name: string } | Record<string, never> => {
    const name = identities.find((identity) => identity.id === pieceId)?.name;
    return name === undefined ? {} : { name };
  };

  const dialogueSpeaker = useMemo(() => {
    if (dialogueCue === null) return null;
    const piece = roster.find((p) => p.id === dialogueCue.pieceId);
    if (piece !== undefined) {
      return {
        role: piece.role,
        trust: piece.T_i,
        credence: piece.credence,
      };
    }
    const identity = identities.find((item) => item.id === dialogueCue.pieceId);
    if (identity !== undefined) {
      return {
        role: identity.attainedRole ?? identity.originRole,
        trust: 0,
      };
    }
    return null;
  }, [dialogueCue, identities, roster]);

  const dialogueLine = useMemo(() => {
    if (dialogueCue === null || dialogueSpeaker === null) return null;
    return lineFor(
      {
        cue: dialogueCue,
        pieceRole: dialogueSpeaker.role,
        trust: dialogueSpeaker.trust,
        ...(dialogueSpeaker.credence === undefined
          ? {}
          : { credence: dialogueSpeaker.credence }),
        ply: snapshot.ply,
        seed,
      },
      worldId,
    );
  }, [dialogueCue, dialogueSpeaker, seed, snapshot.ply, worldId]);

  const interactive =
    phase === 'playing' && board.turn() === playerSide && !board.isGameOver();

  const playerPieces = board.piecesOf(playerSide);
  const observedRoster = useMemo(
    () =>
      projectOwnRosterObservation({
        board,
        side: playerSide,
        roster,
      }),
    [board, playerSide, roster],
  );
  const observedById = useMemo(() => {
    const map = new Map(observedRoster.map((piece) => [piece.id, piece]));
    return map;
  }, [observedRoster]);

  const studio = useMemo(() => {
    const seed = studioSeed.current;
    if (seed === null) return null;
    return studioFromMatch({
      seed,
      events: snapshot.events,
      board,
      observation: observedRoster,
      playerSide,
      dialogueCue,
    });
  }, [board, dialogueCue, observedRoster, playerSide, snapshot.events]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(themeManifestUrl(themeId), {
          signal: controller.signal,
        });
        if (!response.ok) {
          if (!cancelled) {
            setManifest(null);
            setManifestError(
              `Theme manifest for ${themeId} failed to load (${String(response.status)}).`,
            );
          }
          return;
        }
        const parsed = parseThemeManifest(await response.json());
        if (!cancelled) {
          setManifest(parsed);
          setManifestError(null);
        }
      } catch (cause) {
        if (!cancelled) {
          setManifest(null);
          setManifestError(
            cause instanceof Error
              ? cause.message
              : `Theme manifest for ${themeId} failed to load.`,
          );
        }
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [themeId]);

  const speechCount = studio?.speech.length ?? 0;
  if (speechCount !== seenSpeech.current) {
    seenSpeech.current = speechCount;
    speechBornAt.current = Date.now();
  }
  useEffect(() => {
    if (manifest === null || speechCount === 0) return;
    const timer = window.setTimeout(
      () => {
        refresh();
      },
      speechClearMs(
        manifest.speech.holdMs,
        manifest.speech.gapMs,
        visibleSpeech(studio?.speech ?? [], manifest.speech.maxVisible).length,
      ),
    );
    return () => window.clearTimeout(timer);
  }, [manifest, speechCount]);

  useEffect(() => {
    if (
      reported ||
      onMatchFinished === undefined ||
      (phase !== 'game_over' && phase !== 'rout')
    ) {
      return;
    }

    const merged = mergePlayerSquadAfterMatch({
      roster: rosterForMatch,
      identities,
      matches,
      fieldedRoster: initialLineup ?? rosterForMatch,
      matchRoster: roster,
      events: snapshot.events,
      match: matchIndex,
    });
    const result = classifyMatchResult({
      rout: snapshot.rout,
      winScore: snapshot.winScore,
      dismissed: snapshot.dismissed,
    });
    setReported(true);
    onMatchFinished({
      events: [...snapshot.events, ...merged.events],
      rosterEnd: merged.roster,
      identities: merged.identities,
      result,
      winScore: snapshot.winScore,
      engineAudit: snapshot.engineAudit,
      engineDeterminismId: snapshot.determinismId,
      journal: snapshot.journal,
    });
  }, [
    onMatchFinished,
    phase,
    reported,
    roster,
    rosterForMatch,
    initialLineup,
    identities,
    matches,
    matchIndex,
    snapshot.events,
    snapshot.rout,
    snapshot.winScore,
  ]);

  useEffect(() => {
    onCanCheckpoint?.(session.canCheckpoint());
    if (onCheckpoint === undefined || !session.canCheckpoint()) return;
    onCheckpoint(session.checkpoint());
  }, [
    onCanCheckpoint,
    onCheckpoint,
    session,
    snapshot.ply,
    snapshot.phase,
    snapshot.pending,
    snapshot.events.length,
  ]);

  useEffect(() => {
    onLocalChat?.(arenaChat);
  }, [arenaChat, onLocalChat]);

  const exitProps = leaveHandler === undefined ? {} : { onExit: leaveHandler };
  if (pack === null) {
    return (
      <section className="match-screen" role="alert">
        <h1>World pack unavailable</h1>
        <p>{packLoad.error}</p>
      </section>
    );
  }
  if (view === 'arena' && studio !== null) {
    return (
      <LiveArena
        snapshot={snapshot}
        session={session}
        refresh={refresh}
        studio={studio}
        seed={studioSeed.current}
        roster={observedRoster}
        identities={identities}
        dialogue={dialogueLine}
        phase={phaseLabel(phase, playerSide, () => board.turn())}
        subtitle={exhibition ? 'Exhibition' : `Match ${String(matchIndex)}`}
        interactive={interactive}
        themeId={themeId}
        worldId={pack.worldId}
        opener={opener}
        manifestError={manifestError}
        themeChoices={[themeId]}
        manifest={manifest}
        onTheme={() => undefined}
        reducedMotion={reducedMotion}
        onClassic={() => {
          switchView('classic');
        }}
        local={arenaChat}
        onLocal={setArenaChat}
        {...exitProps}
      />
    );
  }

  return (
    <div className="match-screen">
      <header className="match-screen__header">
        <h1>The Kings and I</h1>
        <WorldChrome pack={pack} />
        <p className="match-screen__status">
          Ply {snapshot.ply} ·{' '}
          {phaseLabel(phase, playerSide, () => board.turn())}
        </p>
        {snapshot.ply <= 1 ? (
          <p className="match-screen__opener">{opener}</p>
        ) : null}
        {manifestError !== null ? (
          <p className="match-screen__notice" role="alert">
            {manifestError}
          </p>
        ) : null}
        <div className="match-screen__themes">
          <button
            type="button"
            className="btn"
            onClick={() => {
              switchView('arena');
            }}
          >
            Arena view
          </button>
          {leaveHandler === undefined ? null : (
            <button type="button" className="btn" onClick={leaveHandler}>
              Leave
            </button>
          )}
          <span className="match-screen__world">{themeId}</span>
        </div>
      </header>

      <div className="match-screen__layout">
        <div className="match-screen__board-column">
          <div
            className={
              manifest !== null && studio !== null
                ? 'board-stack board-stack--skinned'
                : 'board-stack'
            }
          >
            {manifest !== null && studio !== null ? (
              <JuiceBoard
                manifest={manifest}
                state={
                  speechStillHeld(speechBornAt.current, manifest, studio)
                    ? studio
                    : { ...studio, speech: [] }
                }
                selectedId={snapshot.selectedPieceId}
                onSelect={() => undefined}
                reducedMotion={reducedMotion}
                speechDock="below"
                showGhosts={false}
              />
            ) : null}
            <div
              className={
                manifest !== null && studio !== null
                  ? 'board-stack__input'
                  : undefined
              }
            >
              <ChessgroundBoard
                board={board}
                playerSide={playerSide}
                interactive={interactive}
                {...(snapshot.lastMove === null
                  ? {}
                  : { lastMove: [snapshot.lastMove[0], snapshot.lastMove[1]] })}
                onMove={(intent) => {
                  void session.submitPlayerIntent(intent).then(() => {
                    refresh();
                  });
                  refresh();
                }}
              />
            </div>
            <div className="board-stack__overlays">
              {playerPieces.map((piece) => {
                const observed = observedById.get(piece.id);
                if (observed === undefined) return null;
                return (
                  <PieceOverlay
                    key={piece.id}
                    piece={observed}
                    {...namePropsFor(piece.id)}
                    square={piece.square}
                    selected={snapshot.selectedPieceId === piece.id}
                    onSelect={() => {
                      session.selectPiece(
                        snapshot.selectedPieceId === piece.id ? null : piece.id,
                      );
                      refresh();
                    }}
                  />
                );
              })}
            </div>
          </div>

          {dialogueLine !== null && dialogueCue !== null ? (
            <DialogueBubble
              speaker={roleNoun(pack, dialogueSpeaker?.role ?? 'Pawn')}
              line={dialogueLine}
            />
          ) : null}
        </div>

        <aside className="match-screen__sidebar">
          <RelationshipInspector
            roster={observedRoster}
            selectedPieceId={snapshot.selectedPieceId}
          />

          {dialogueCue?.eventKind === 'quiet_quit' && pending === null ? (
            <QuietQuitPanel
              {...namePropsFor(dialogueCue.pieceId)}
              role={observedById.get(dialogueCue.pieceId)?.role ?? 'Piece'}
              san={dialogueCue.san}
              trust={observedById.get(dialogueCue.pieceId)?.trust ?? 'wary'}
            />
          ) : null}

          {pending?.verdict === 'MORAL_REFUSAL' ? (
            <OverridePanel
              pending={pending}
              {...namePropsFor(pending.actor.id)}
              onOverride={() => {
                void session.confirmOverride().then(() => {
                  refresh();
                });
              }}
              onReplan={() => {
                session.replanAfterRefusal();
                refresh();
              }}
            />
          ) : null}

          {pending?.verdict === 'DESERTION_MUTINY' ? (
            <DesertionPanel
              pending={pending}
              {...namePropsFor(pending.actor.id)}
              onAcknowledge={() => {
                void session.acknowledgeDesertion().then(() => {
                  refresh();
                });
              }}
            />
          ) : null}

          {phase === 'succession_spectate' ? (
            <div className="verdict-panel verdict-panel--succession">
              <h2>{renderNotice('successionCoda', {}, pack.worldId).title}</h2>
              <p>{renderNotice('successionCoda', {}, pack.worldId).body}</p>
              <div className="roster-screen__actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    void session.stepSuccession().then(() => {
                      refresh();
                    });
                  }}
                >
                  Step King&apos;s move
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    void session.fastForwardSuccession().then(() => {
                      refresh();
                    });
                  }}
                >
                  Fast-forward to end
                </button>
              </div>
            </div>
          ) : null}

          {phase === 'rout' ? (
            <div className="verdict-panel verdict-panel--rout">
              <h2>{renderNotice('rout', {}, pack.worldId).title}</h2>
              <p>{renderNotice('rout', {}, pack.worldId).body}</p>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function speechStillHeld(
  bornAt: number,
  manifest: ThemeManifest,
  studio: StudioBoardState,
): boolean {
  if (studio.speech.length === 0) return false;
  const visible = visibleSpeech(
    studio.speech,
    manifest.speech.maxVisible,
  ).length;
  return (
    Date.now() - bornAt <
    speechClearMs(manifest.speech.holdMs, manifest.speech.gapMs, visible)
  );
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = (): void => setReduced(query.matches);
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);
  return reduced;
}
