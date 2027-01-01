/**
 * Drive the theme board from a live match.
 *
 * Positions come from the board. Mood, speech, and the capture beat come
 * from the match log, projected into qualitative presentation events.
 * Enemy trust is not read: only the player's observation bands cross over.
 */
import { LivingBoard, type Role, type Side } from '../chess';
import { lineupPieceIdFactory } from '../orchestration/lineup';
import type { ObservationPiece } from '../orchestration/observation';
import type { DialogueCue } from '../orchestration/matchSession';
import type { MatchEvent, PieceState } from '../psychology';
import { cueWinsOverQuips } from './arenaMatch';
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

/** Opening presentation seed so a resumed match can replay the full log. */
export function openingStudioSeed(
  playerSide: Side,
  initialLineup: readonly PieceState[] | undefined,
): MatchStudioSeed {
  const board =
    initialLineup === undefined
      ? LivingBoard.standard()
      : LivingBoard.standard(
          lineupPieceIdFactory({ [playerSide]: initialLineup }),
        );
  return seedFromBoard(board);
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
  readonly playerSide: 'w' | 'b';
  readonly dialogueCue?: DialogueCue | null;
}): StudioBoardState {
  let state = applyPresentation(EMPTY_STUDIO, openingSnapshot(input));
  const projected = presentationFromMatch(
    input.events,
    input.seed,
    input.playerSide,
    input.dialogueCue,
  );
  for (const event of projected) {
    state = applyPresentation(state, event);
  }
  return reconcile(state, input.board, input.observation);
}

/** The match log as presentation beats the player is allowed to see. */
export function presentationFromMatch(
  events: readonly MatchEvent[],
  seed: MatchStudioSeed,
  playerSide: 'w' | 'b',
  dialogueCue?: DialogueCue | null,
): readonly PresentationEvent[] {
  return withSpeech(
    projectMatchLog(events, seed),
    playerSide,
    seed,
    dialogueCue,
  );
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
  playerSide: 'w' | 'b',
  seed: MatchStudioSeed,
  dialogueCue?: DialogueCue | null,
): readonly PresentationEvent[] {
  const sideById = new Map(
    seed.pieces.map((piece) => [piece.pieceId, piece.side]),
  );
  const spoken: PresentationEvent[] = [];
  let latestPly = 0;
  let lastOwnPly = 0;
  for (const event of events) {
    if (event.type === 'move' || event.type === 'capture') {
      latestPly = event.ply;
      const speaker = event.type === 'move' ? event.pieceId : event.attackerId;
      if (sideById.get(speaker) === playerSide) lastOwnPly = event.ply;
    }
  }
  let ply = 0;
  const suppressLatest = cueWinsOverQuips(dialogueCue);
  for (const event of events) {
    if (privateEnemyBeat(event, playerSide, sideById)) continue;
    if (event.type === 'move' || event.type === 'capture') {
      ply = event.ply;
    }
    spoken.push(event);
    if (suppressLatest && (ply === latestPly || ply === lastOwnPly)) {
      continue;
    }
    spoken.push(...quipsFor(event, playerSide, sideById));
  }
  return spoken;
}

/** Witness appraisals and private ability reads are not board facts. */
function privateEnemyBeat(
  event: PresentationEvent,
  playerSide: 'w' | 'b',
  sideById: ReadonlyMap<string, 'w' | 'b'>,
): boolean {
  if (event.type !== 'knowledge' && event.type !== 'loyalty') return false;
  const side = sideById.get(event.pieceId);
  return side !== undefined && side !== playerSide;
}

function quipsFor(
  event: PresentationEvent,
  playerSide: 'w' | 'b',
  sideById: ReadonlyMap<string, 'w' | 'b'>,
): readonly PresentationEvent[] {
  const speaker = speakerOf(event);
  if (speaker !== null && sideById.get(speaker) !== playerSide) {
    // A move is visible. A private appraisal is not, and those beats are
    // already dropped. Enemy pieces still do not speak for the player.
    if (
      event.type !== 'move' &&
      event.type !== 'capture' &&
      event.type !== 'mutiny' &&
      event.type !== 'promote' &&
      event.type !== 'mourn' &&
      event.type !== 'terminal'
    ) {
      return [];
    }
  }
  switch (event.type) {
    case 'move':
      return sideById.get(event.pieceId) === playerSide
        ? [{ type: 'quip', pieceId: event.pieceId, quipId: 'move_line' }]
        : [];
    case 'capture':
      return [
        ...(sideById.get(event.victimId) === playerSide
          ? [
              {
                type: 'quip' as const,
                pieceId: event.victimId,
                quipId: 'captured_cry',
              },
            ]
          : []),
        ...(sideById.get(event.attackerId) === playerSide
          ? [
              {
                type: 'quip' as const,
                pieceId: event.attackerId,
                quipId: 'capture_blow',
              },
            ]
          : []),
      ];
    case 'mood':
      return event.mood === 'defiant' &&
        sideById.get(event.pieceId) === playerSide
        ? [{ type: 'quip', pieceId: event.pieceId, quipId: 'mutiny_line' }]
        : [];
    case 'mutiny':
      return event.phase === 'desert' &&
        sideById.get(event.pieceId) === playerSide
        ? [{ type: 'quip', pieceId: event.pieceId, quipId: 'mutiny_line' }]
        : [];
    case 'loyalty':
      return sideById.get(event.pieceId) === playerSide
        ? [{ type: 'quip', pieceId: event.pieceId, quipId: 'loyalty_aside' }]
        : [];
    case 'knowledge':
      return event.band === 'rumor' &&
        sideById.get(event.pieceId) === playerSide
        ? [{ type: 'quip', pieceId: event.pieceId, quipId: 'knowledge_aside' }]
        : [];
    case 'snapshot':
    case 'debrief':
    case 'quip':
    case 'promote':
    case 'mourn':
    case 'terminal':
      return [];
    default: {
      const unexpected: never = event;
      return unexpected;
    }
  }
}

function speakerOf(event: PresentationEvent): string | null {
  switch (event.type) {
    case 'move':
    case 'mood':
    case 'knowledge':
    case 'loyalty':
    case 'mutiny':
    case 'quip':
    case 'promote':
    case 'mourn':
    case 'terminal':
      return event.pieceId;
    case 'capture':
      return event.attackerId;
    case 'snapshot':
    case 'debrief':
      return null;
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

/** Match-end is a session phase, not a log event. Remaining pieces play the vignette. */
export function terminalPresentation(input: {
  readonly phase: string;
  readonly winScore: number;
  readonly dismissed: boolean;
  readonly pieces: readonly PresentationPiece[];
  readonly playerSide: 'w' | 'b';
}): readonly PresentationEvent[] {
  if (
    input.phase !== 'game_over' &&
    input.phase !== 'rout' &&
    input.phase !== 'succession_spectate'
  ) {
    return [];
  }
  const playerWon =
    !input.dismissed && input.phase !== 'rout' && input.winScore > 50;
  const draw =
    !input.dismissed && input.phase !== 'rout' && input.winScore === 50;
  const cause =
    input.phase === 'rout'
      ? 'the army broke'
      : input.dismissed
        ? 'the commander was dismissed'
        : 'the match is over';
  return input.pieces
    .filter((piece) => piece.onBoard)
    .map((piece) => {
      const own = piece.side === input.playerSide;
      const outcome: 'victory' | 'mourn' = draw
        ? 'mourn'
        : own === playerWon
          ? 'victory'
          : 'mourn';
      return {
        type: 'terminal' as const,
        pieceId: piece.id,
        outcome,
        cause,
      };
    });
}
