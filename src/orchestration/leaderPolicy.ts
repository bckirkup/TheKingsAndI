import type { LivingBoard } from '../chess';
import type { SeededRandom } from '../core/random';

import {
  ARCHETYPE_CAPTURE_RISK,
  LEADER_POLICY_CONFIG,
  legalScoredMoves,
  pickByScore,
  tacticalScore,
  type ScoredMove,
} from './moveScoring';

export type OpponentArchetype =
  | 'tyrannical'
  | 'supportive'
  | 'volatile'
  | 'servant'
  | 'random';

export {
  ARCHETYPE_CAPTURE_RISK,
  LEADER_POLICY_CONFIG,
  legalScoredMoves,
  pickByScore,
  scoreLeaderMove,
  tacticalScore,
  type LeaderPolicyConfig,
  type ScoredMove,
} from './moveScoring';

function withSan(move: ScoredMove): ScoredMove & { readonly san: string } {
  return { ...move, san: move.features.san };
}

/** Opposing commander policy — difficulty selects archetype, never depth (ADR 0025). */
export function chooseOpponentMove(
  board: LivingBoard,
  random: SeededRandom,
  archetype: OpponentArchetype = 'random',
  excludedSans: ReadonlySet<string> = new Set(),
  config = LEADER_POLICY_CONFIG,
): string | undefined {
  const moves = legalScoredMoves(board)
    .map(withSan)
    .filter((move) => !excludedSans.has(move.san));
  if (moves.length === 0) return undefined;

  let chosen: ScoredMove | undefined;
  switch (archetype) {
    case 'tyrannical':
      chosen = pickByScore(
        board,
        moves,
        random,
        (feature) => tacticalScore(feature, ARCHETYPE_CAPTURE_RISK.tyrannical),
        config,
      );
      break;
    case 'supportive':
      chosen = pickByScore(
        board,
        moves,
        random,
        (feature) => tacticalScore(feature, ARCHETYPE_CAPTURE_RISK.supportive),
        config,
      );
      break;
    case 'volatile':
      chosen = moves[random.nextInt(moves.length)];
      break;
    case 'servant':
      chosen = pickByScore(
        board,
        moves,
        random,
        (feature) => -feature.pCaptured,
        config,
      );
      break;
    case 'random':
    default:
      chosen = moves[random.nextInt(moves.length)];
      break;
  }
  return chosen?.features.san ?? moves[0]?.san;
}
