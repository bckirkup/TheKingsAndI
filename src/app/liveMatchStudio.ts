/**
 * Drive the theme board from a live match.
 *
 * Positions come from the board. Mood, speech, and the capture beat come
 * from the match log, projected into qualitative presentation events.
 * Enemy trust is not read: only the player's observation bands cross over.
 */
import type { LivingBoard, Role, Side } from '../chess';
import type { ObservationPiece } from '../orchestration/observation';
import type { MatchEvent } from '../psychology';
import {
  applyPresentation,
  EMPTY_STUDIO,
  type LoyaltyBand,
  type PieceRoleName,
  type PresentationEvent,
  type PresentationPiece,
  type StudioBoardState,
} from '../ui/themeSlice/contract';
import { projectMatchLog, type ProjectionPiece } from '../ui/themeSlice/feed';

const ROLE_NAME: Record<Role, PieceRoleName> = {
  K: 'King',
  Q: 'Queen',
  R: 'Rook',
  B: 'Bishop',
  N: 'Knight',
  P: 'Pawn',
};

export interface MatchStudioSeed {
  readonly fen: string;
  readonly pieces: readonly ProjectionPiece[];
}

export function seedFromBoard(board: LivingBoard): MatchStudioSeed {
  const pieces: ProjectionPiece[] = [];
  for (const side of ['w', 'b'] as const) {
    for (const piece of board.piecesOf(side)) {
      pieces.push({
        pieceId: piece.id,
        role: ROLE_NAME[piece.role],
        side,
        square: piece.square,
      });
    }
  }
  return { fen: board.fen(), pieces };
}

export function studioFromMatch(input: {
  readonly seed: MatchStudioSeed;
  readonly events: readonly MatchEvent[];
  readonly board: LivingBoard;
  readonly observation: readonly ObservationPiece[];
}): StudioBoardState {
  let state = applyPresentation(EMPTY_STUDIO, openingSnapshot(input));
  const projected = withSpeech(projectMatchLog(input.events, input.seed));
  for (const event of projected) {
    state = applyPresentation(state, event);
  }
  return reconcile(state, input.board, input.observation);
}

function openingSnapshot(input: {
  readonly seed: MatchStudioSeed;
  readonly observation: readonly ObservationPiece[];
}): PresentationEvent {
  const loyalty = loyaltyById(input.observation);
  const pieces: PresentationPiece[] = input.seed.pieces.map((piece) => ({
    id: piece.pieceId,
    role: piece.role,
    side: piece.side,
    square: piece.square,
    mood: 'idle',
    loyalty: loyalty.get(piece.pieceId) ?? 'wary',
    knowledge: 'sure',
    onBoard: true,
  }));
  return { type: 'snapshot', fen: input.seed.fen, pieces };
}

function withSpeech(
  events: readonly PresentationEvent[],
): readonly PresentationEvent[] {
  const spoken: PresentationEvent[] = [];
  for (const event of events) {
    spoken.push(event);
    spoken.push(...quipsFor(event));
  }
  return spoken;
}

function quipsFor(event: PresentationEvent): readonly PresentationEvent[] {
  switch (event.type) {
    case 'move':
      return [{ type: 'quip', pieceId: event.pieceId, quipId: 'move_line' }];
    case 'capture':
      return [
        {
          type: 'quip',
          pieceId: event.victimId,
          quipId: 'captured_cry',
        },
        {
          type: 'quip',
          pieceId: event.attackerId,
          quipId: 'capture_blow',
        },
      ];
    case 'mood':
      return event.mood === 'defiant'
        ? [{ type: 'quip', pieceId: event.pieceId, quipId: 'mutiny_line' }]
        : [];
    case 'mutiny':
      return event.phase === 'desert'
        ? [{ type: 'quip', pieceId: event.pieceId, quipId: 'mutiny_line' }]
        : [];
    case 'loyalty':
      return [
        { type: 'quip', pieceId: event.pieceId, quipId: 'loyalty_aside' },
      ];
    case 'knowledge':
      return event.band === 'rumor'
        ? [{ type: 'quip', pieceId: event.pieceId, quipId: 'knowledge_aside' }]
        : [];
    case 'snapshot':
    case 'debrief':
    case 'quip':
      return [];
    default: {
      const unexpected: never = event;
      return unexpected;
    }
  }
}

function reconcile(
  state: StudioBoardState,
  board: LivingBoard,
  observation: readonly ObservationPiece[],
): StudioBoardState {
  const live = new Map<string, { square: string; role: PieceRoleName }>();
  for (const side of ['w', 'b'] as const satisfies readonly Side[]) {
    for (const piece of board.piecesOf(side)) {
      live.set(piece.id, {
        square: piece.square,
        role: ROLE_NAME[piece.role],
      });
    }
  }
  const loyalty = loyaltyById(observation);
  return {
    ...state,
    fen: board.fen(),
    pieces: state.pieces.map((piece) => {
      const current = live.get(piece.id);
      const band = loyalty.get(piece.id);
      if (current === undefined) {
        return { ...piece, onBoard: false };
      }
      return {
        ...piece,
        square: current.square,
        role: current.role,
        onBoard: true,
        ...(band === undefined ? {} : { loyalty: band }),
      };
    }),
  };
}

function loyaltyById(
  observation: readonly ObservationPiece[],
): ReadonlyMap<string, LoyaltyBand> {
  return new Map(observation.map((piece) => [piece.id, piece.trust]));
}
