import { LivingBoard } from '../src/chess';
import { createSeededRandom, type SeededRandom } from '../src/core/random';
import type { EnginePort } from '../src/engine/types';
import type { OpponentArchetype } from '../src/orchestration/leaderPolicy';
import {
  runHeadlessMatch,
  type HeadlessLeaderPort,
  type HeadlessMatchResult,
  type OverrideAskContext,
} from '../src/orchestration';
import type { EnemyMoveChooser } from '../src/orchestration/enemyTurn';
import type { PieceState } from '../src/psychology';

import { DEFAULT_OPPONENT, type Leader } from './cli';
import {
  createPriorLeaderObservation,
  leaderPolicy,
  legalScoredMoves,
  type LeaderContext,
  type LeaderObservation,
} from './leaders';
import { createStartingRoster } from './roster';
import {
  createJournallingLeader,
  scriptedAgent,
  type JournalAgent,
  type JournalEntry,
} from './journal';

const MAX_PLIES = 200;
const REDEEMER_SWITCH_MATCH = 10;

function leaderPort(
  style: Leader,
  contextBase: Omit<LeaderContext, 'ply'>,
): HeadlessLeaderPort {
  const policy = leaderPolicy(style);
  return {
    chooseMove(board, side, random, ply, refusedSans) {
      const moves = legalScoredMoves(board).filter(
        (move) => refusedSans?.has(move.features.san) !== true,
      );
      if (moves.length === 0) return undefined;
      const context: LeaderContext = { ...contextBase, ply };
      const choice = policy.chooseMove(board, moves, random, context);
      if (choice === undefined) return undefined;
      const mover = board.pieceAt(choice.intent.from);
      if (mover?.side !== side) return undefined;
      return {
        moverId: mover.id,
        intent: choice.intent,
        san: choice.features.san,
        leaderImpliedBias: choice.leaderImpliedBias,
      };
    },
    shouldOverride(random, ply) {
      return policy.shouldOverride(random, { ...contextBase, ply });
    },
  };
}

export interface RunMatchOptions {
  readonly seed: number;
  readonly leader: Leader;
  readonly matchIndex: number;
  readonly campaignMatch: number;
  readonly roster: readonly PieceState[];
  readonly initialLineup?: readonly PieceState[];
  readonly enemyRoster?: readonly PieceState[];
  readonly initialEnemyLineup?: readonly PieceState[];
  readonly opponent?: Leader;
  readonly leaderObservation?: LeaderObservation;
  readonly opponentObservation?: LeaderObservation;
  readonly leaderSeminar?: LeaderContext['seminar'];
  readonly opponentSeminar?: LeaderContext['seminar'];
  readonly enemyTrackedIdentities?: number;
  readonly engine: EnginePort;
  readonly journalEntries?: JournalEntry[];
  readonly journalAgent?: JournalAgent;
  /** Persona/agent for the player seat; defaults to `journalAgent`, then scripted. */
  readonly leaderJournalAgent?: JournalAgent;
  /** Persona/agent for the opponent seat; defaults to `journalAgent`, then scripted. */
  readonly opponentJournalAgent?: JournalAgent;
  /** Styles sampled for each leader-seat entry's containment envelope (ADR 0063 §3). */
  readonly envelopeStyles?: readonly Leader[];
  /** Ply cap for the underlying match; defaults to the full match length. */
  readonly maxPlies?: number;
  readonly griefEnabled?: boolean;
}

export async function runMatch(
  options: RunMatchOptions,
): Promise<HeadlessMatchResult> {
  const random = createSeededRandom(options.seed);
  const contextBase = {
    matchIndex: options.matchIndex,
    campaignMatch: options.campaignMatch,
    redeemerSwitchMatch: REDEEMER_SWITCH_MATCH,
  };
  const playerContextBase = {
    ...contextBase,
    observation: options.leaderObservation ?? createPriorLeaderObservation(),
    ...(options.leaderSeminar === undefined
      ? {}
      : { seminar: options.leaderSeminar }),
  };
  const opponentContextBase = {
    ...contextBase,
    observation: options.opponentObservation ?? createPriorLeaderObservation(),
    ...(options.opponentSeminar === undefined
      ? {}
      : { seminar: options.opponentSeminar }),
  };
  const opponent = options.opponent ?? DEFAULT_OPPONENT;
  const rawOpponentPort = leaderPort(opponent, opponentContextBase);
  const rawLeaderPort = leaderPort(options.leader, playerContextBase);
  const journalConfig =
    options.journalEntries === undefined
      ? undefined
      : { entries: options.journalEntries };
  const envelopeSamplers = options.envelopeStyles?.map((style) => ({
    style,
    policy: leaderPolicy(style),
    context: playerContextBase,
  }));
  const opponentPort =
    journalConfig === undefined
      ? rawOpponentPort
      : createJournallingLeader(rawOpponentPort, {
          ...journalConfig,
          agent:
            options.opponentJournalAgent ??
            options.journalAgent ??
            scriptedAgent('scripted:opponent'),
          match: options.matchIndex,
        });
  const playerPort =
    journalConfig === undefined
      ? rawLeaderPort
      : createJournallingLeader(rawLeaderPort, {
          ...journalConfig,
          agent:
            options.leaderJournalAgent ??
            options.journalAgent ??
            scriptedAgent('scripted:leader'),
          match: options.matchIndex,
          ...(envelopeSamplers === undefined ? {} : { envelopeSamplers }),
        });
  // Adaptive styles are not OpponentArchetype members; the injected chooser
  // carries the full policy, so the archetype label is only a fallback tag.
  const adaptiveOpponent =
    opponent === 'chastened' ||
    opponent === 'escalator' ||
    opponent === 'roster_first';
  const opponentArchetype: OpponentArchetype = adaptiveOpponent
    ? 'tyrannical'
    : (opponent as OpponentArchetype);
  // Always inject the rich harness move policy so black matches white on
  // repetition, pawn prospect, and style-shaped risk. Non-adaptive seats use
  // the raw port so black moves do not enter the shared journal (authored
  // decisionIndex stays on the measured seat); adaptive seats keep journaling
  // through opponentPort as before. Override insistence for the five
  // OpponentArchetype styles stays on the historical
  // `overrideRefusals: archetype === 'tyrannical'` path.
  const movePort = adaptiveOpponent ? opponentPort : rawOpponentPort;
  const opponentMoveChooser: EnemyMoveChooser = async (
    board,
    side,
    random,
    ply,
    refusedSans,
    context,
  ) =>
    (await movePort.chooseMove(board, side, random, ply, refusedSans, context))
      ?.san;
  return runHeadlessMatch({
    random,
    maxPlies: options.maxPlies ?? MAX_PLIES,
    playerSide: 'w',
    leader: playerPort,
    opponent: opponentPort,
    initialRoster: options.roster,
    ...(options.initialLineup === undefined
      ? {}
      : { initialLineup: options.initialLineup }),
    engine: options.engine,
    opponentArchetype,
    opponentMoveChooser,
    ...(adaptiveOpponent
      ? {
          opponentOverrideChooser: (
            random: SeededRandom,
            ply: number,
            context?: OverrideAskContext,
          ) => opponentPort.shouldOverride(random, ply, context),
        }
      : {}),
    ...(options.enemyRoster === undefined
      ? {}
      : { initialEnemyRoster: options.enemyRoster }),
    ...(options.initialEnemyLineup === undefined
      ? {}
      : { initialEnemyLineup: options.initialEnemyLineup }),
    ...(options.enemyTrackedIdentities === undefined
      ? {}
      : { enemyTrackedIdentities: options.enemyTrackedIdentities }),
    matchIndex: options.matchIndex,
    ...(options.griefEnabled === undefined
      ? {}
      : { griefEnabled: options.griefEnabled }),
  });
}

export async function runMatchFromFreshRoster(
  options: Omit<RunMatchOptions, 'roster'> & {
    readonly initialTrust?: number;
  },
): Promise<HeadlessMatchResult> {
  const board = LivingBoard.standard();
  const random = createSeededRandom(options.seed);
  const roster = createStartingRoster(
    board,
    'w',
    options.initialTrust ?? 20,
    random.nextInt(10_000) / 10_000,
  );
  return runMatch({ ...options, roster });
}
