import {
  extractMoveFeatures,
  promotionProspectByPiece,
  type LivingBoard,
  type MoveFeatures,
  type MoveIntent,
} from '../chess';
import type { SeededRandom } from '../core/random';

/**
 * Shared leader/opponent move scoring (ADR 0025).
 *
 * White harness policies (`sim/leaders.ts`) and black opponent selection
 * (`chooseOpponentMove`) must share repetition avoidance, pawn-advance
 * prospect, and style-shaped capture risk so style-vs-style win scores
 * measure leadership rather than asymmetric chess heuristics.
 */
export interface LeaderPolicyConfig {
  readonly repetitionPenalty: number;
  readonly pawnAdvanceWeight: number;
}

export const LEADER_POLICY_CONFIG: LeaderPolicyConfig = {
  /** Penalize moves that recreate an already-seen position. */
  repetitionPenalty: -1_000,
  /** Small reward per permille of friendly promotion prospect gained. */
  pawnAdvanceWeight: 0.02,
} as const;

/** Capture-risk weights keyed by opposing-commander archetype. */
export const ARCHETYPE_CAPTURE_RISK: Readonly<
  Record<'tyrannical' | 'supportive', number>
> = {
  /** Matches the white `tyrannical` harness policy. */
  tyrannical: 2,
  /** Matches the white `supportive` harness policy. */
  supportive: 25,
} as const;

export interface ScoredMove {
  readonly intent: MoveIntent;
  readonly features: MoveFeatures;
}

function prospectTotal(prospect: Readonly<Record<string, number>>): number {
  return Object.values(prospect).reduce((total, value) => total + value, 0);
}

export function tacticalScore(
  feature: MoveFeatures,
  riskWeight: number,
): number {
  return (
    feature.materialDelta * 10 +
    feature.deltaVCapture * 3 +
    feature.kingSafetyDelta * 2 -
    feature.pCaptured * riskWeight
  );
}

export function scoreLeaderMove(
  board: LivingBoard,
  move: ScoredMove,
  tactical: (feature: MoveFeatures) => number,
  config: LeaderPolicyConfig = LEADER_POLICY_CONFIG,
  beforeProspectTotal?: number,
): number {
  const mover = board.pieceOf(move.features.moverId);
  const before =
    beforeProspectTotal ??
    (mover === undefined
      ? 0
      : prospectTotal(promotionProspectByPiece(board, mover.side)));
  const after = prospectTotal(move.features.promotionProspectByPiece);
  const repetitions = board.repetitionCountAfter(move.intent);
  return (
    tactical(move.features) +
    (after - before) * config.pawnAdvanceWeight +
    Math.max(0, repetitions - 1) * config.repetitionPenalty
  );
}

export function legalScoredMoves(board: LivingBoard): ScoredMove[] {
  return board.legalMoves().map((intent) => {
    const features = extractMoveFeatures(board, intent);
    return { intent, features };
  });
}

export function pickByScore(
  board: LivingBoard,
  moves: readonly ScoredMove[],
  random: SeededRandom,
  scorer: (feature: MoveFeatures) => number,
  config: LeaderPolicyConfig = LEADER_POLICY_CONFIG,
): ScoredMove | undefined {
  if (moves.length === 0) return undefined;
  const mover = board.pieceOf(moves[0]?.features.moverId ?? '');
  const beforeProspectTotal =
    mover === undefined
      ? 0
      : prospectTotal(promotionProspectByPiece(board, mover.side));
  let bestScore = Number.NEGATIVE_INFINITY;
  const best: ScoredMove[] = [];
  for (const move of moves) {
    const score = scoreLeaderMove(
      board,
      move,
      scorer,
      config,
      beforeProspectTotal,
    );
    if (score > bestScore) {
      best.length = 0;
      best.push(move);
      bestScore = score;
    } else if (score === bestScore) {
      best.push(move);
    }
  }
  const first = best[0];
  if (first === undefined) return undefined;
  return best.length === 1 ? first : best[random.nextInt(best.length)];
}
