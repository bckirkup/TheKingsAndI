/**
 * Project a match log into presentation events.
 *
 * Causes name the act. Numbers on the match event stay on the match event.
 */
import { Chess, type Move, type Square } from 'chess.js';

import type { MatchEvent } from '../../../psychology';
import type { PieceMood, PresentationEvent } from '../contract';

export interface ProjectionPiece {
  readonly pieceId: string;
  readonly role: 'King' | 'Queen' | 'Rook' | 'Bishop' | 'Knight' | 'Pawn';
  readonly side: 'w' | 'b';
  readonly square: string;
}

const SQUARE = /^[a-h][1-8]$/;

/** An illegal SAN has no square to show; the mood still names the order. */
const UNPLAYABLE_ORDER = 'the order could not be played';

interface LastMove {
  readonly from: string;
  readonly to: string;
  readonly pieceId: string;
  readonly ply: number;
}

interface BoardView {
  chess: Chess;
  readonly squareById: Map<string, string>;
  readonly idBySquare: Map<string, string>;
  readonly roleById: ReadonlyMap<string, ProjectionPiece['role']>;
  lastMove: LastMove | null;
}

type MoveEvent = Extract<MatchEvent, { t: 'MOVE' }>;

export function projectMatchLog(
  events: readonly MatchEvent[],
  seed: { readonly fen: string; readonly pieces: readonly ProjectionPiece[] },
): readonly PresentationEvent[] {
  const board = boardFromSeed(seed);
  const projected: PresentationEvent[] = [];
  for (const event of events) {
    projected.push(...foldEvent(board, event));
  }
  return projected;
}

function boardFromSeed(seed: {
  readonly fen: string;
  readonly pieces: readonly ProjectionPiece[];
}): BoardView {
  const squareById = new Map<string, string>();
  const idBySquare = new Map<string, string>();
  const roleById = new Map<string, ProjectionPiece['role']>();
  for (const piece of seed.pieces) {
    squareById.set(piece.pieceId, piece.square);
    idBySquare.set(piece.square, piece.pieceId);
    roleById.set(piece.pieceId, piece.role);
  }
  return {
    chess: new Chess(seed.fen),
    squareById,
    idBySquare,
    roleById,
    lastMove: null,
  };
}

function foldEvent(
  board: BoardView,
  event: MatchEvent,
): readonly PresentationEvent[] {
  switch (event.t) {
    case 'MOVE':
      return [projectMove(board, event)];
    case 'KING_EXPOSED_TURN_CEDED':
      cedeTurn(board);
      return [];
    case 'CAPTURE': {
      const capture = projectCapture(board, event);
      return capture === null ? [] : [capture];
    }
    case 'DESERTION':
      return [projectDesertion(board, event.pieceId)];
    case 'REFUSAL':
      return projectRefusal(event.pieceId);
    case 'OVERRIDE':
      return [
        {
          type: 'mood',
          pieceId: event.pieceId,
          mood: 'defiant',
          cause: 'the order was insisted',
        },
      ];
    case 'PANIC_ONSET':
      return event.dreading.map((pieceId) => ({
        type: 'mood' as const,
        pieceId,
        mood: 'panicked' as const,
        cause: panicCause(event.trigger),
      }));
    case 'DESERTION_WITNESS':
      return [
        {
          type: 'knowledge',
          pieceId: event.witnessId,
          band: 'rumor',
          cause: witnessCause(event.appraisal),
        },
      ];
    case 'ABILITY_OBSERVATION':
      return [
        {
          type: 'knowledge',
          pieceId: event.pieceId,
          band: event.vindicated ? 'sure' : 'rumor',
          cause: event.vindicated
            ? 'the call was borne out'
            : 'the call was not borne out',
        },
      ];
    case 'COSTLY_SIGNAL':
      return [
        {
          type: 'loyalty',
          pieceId: event.pieceId,
          band: 'loyal',
          cause: 'a costly signal was seen',
        },
      ];
    case 'PROMOTION':
      return [
        {
          type: 'mood',
          pieceId: event.pieceId,
          mood: 'smug',
          cause: 'the pawn reached the last rank',
        },
        {
          type: 'promote',
          pieceId: event.pieceId,
          cause: 'the pawn reached the last rank',
        },
      ];
    case 'RELIEF':
      return [
        {
          type: 'mood',
          pieceId: event.pieceId,
          mood: 'idle',
          cause: 'the feared line passed',
        },
      ];
    case 'HOPE_EXTINGUISHED':
    case 'HOPE_REKINDLED':
    case 'SQUAD_FIELDING':
    case 'SQUAD_OBSOLESCENCE':
    case 'ABILITY_GRADE':
    case 'ABILITY_DRIP':
    case 'REPAIR':
    case 'REGARD':
    case 'BITTERNESS_FORMED':
    case 'SHAME_EXPOSURE':
      return [];
    case 'GRIEF_MOURNING':
      return [projectMourning(event)];
    case 'PSYCH_DELTA':
    case 'POSTHUMOUS_CLASS_CREDIT':
    case 'SACRIFICE_WITNESSED':
    case 'ROSTER_BENCH':
    case 'ROSTER_FIRE':
    case 'ROSTER_RECRUIT':
    case 'FATALISTIC_WITNESS':
    case 'HEROISM_NOMINATION':
      return [];
    default: {
      const unexpected: never = event;
      return unexpected;
    }
  }
}

function projectMove(board: BoardView, event: MoveEvent): PresentationEvent {
  const mood = moodForVerdict(event.verdict);
  const played = playSan(board.chess, event.san);
  if (played === null) {
    return {
      type: 'mood',
      pieceId: event.pieceId,
      mood,
      cause: UNPLAYABLE_ORDER,
    };
  }

  const flight = castleRookFlight(played);
  const rookId =
    flight === null ? undefined : board.idBySquare.get(flight.from);
  const victimAt = capturedSquare(played);
  const victimId =
    victimAt === null ? undefined : board.idBySquare.get(victimAt);

  relocate(board, event.pieceId, played.to);
  if (flight !== null && rookId !== undefined && rookId !== event.pieceId) {
    relocate(board, rookId, flight.to);
  }
  if (victimId !== undefined && victimId !== event.pieceId) {
    drop(board, victimId);
  }

  board.lastMove = {
    from: played.from,
    to: played.to,
    pieceId: event.pieceId,
    ply: event.ply,
  };
  return {
    type: 'move',
    ply: event.ply,
    san: event.san,
    pieceId: event.pieceId,
    from: played.from,
    to: played.to,
    mood,
  };
}

function projectCapture(
  board: BoardView,
  event: Extract<MatchEvent, { t: 'CAPTURE' }>,
): PresentationEvent | null {
  const last = board.lastMove;
  if (last === null || last.ply !== event.ply || last.pieceId !== event.by) {
    return null;
  }
  return {
    type: 'capture',
    ply: event.ply,
    attackerId: event.by,
    victimId: event.victim,
    from: last.from,
    square: last.to,
  };
}

function projectRefusal(pieceId: string): readonly PresentationEvent[] {
  const cause = 'the piece refused the order';
  return [
    { type: 'mutiny', pieceId, phase: 'shiver', cause },
    { type: 'mutiny', pieceId, phase: 'back_turn', cause },
    { type: 'mutiny', pieceId, phase: 'refuse', cause },
    { type: 'mood', pieceId, mood: 'defiant', cause },
  ];
}

function projectMourning(
  event: Extract<MatchEvent, { t: 'GRIEF_MOURNING' }>,
): PresentationEvent {
  return {
    type: 'mourn',
    pieceId: event.pieceId,
    mournedId: event.mournedId,
    cause: griefCause(event.cause),
  };
}

function griefCause(
  cause: Extract<MatchEvent, { t: 'GRIEF_MOURNING' }>['cause'],
): string {
  switch (cause) {
    case 'captured':
      return 'a captured comrade is mourned';
    case 'deserted':
      return 'a departed comrade is mourned';
    case 'career_ended':
      return 'a finished career is mourned';
    default: {
      const unexpected: never = cause;
      return unexpected;
    }
  }
}

function projectDesertion(
  board: BoardView,
  pieceId: string,
): PresentationEvent {
  withdrawNonKing(board, pieceId);
  return {
    type: 'mutiny',
    pieceId,
    phase: 'desert',
    cause: 'the piece left after refusing the order',
  };
}

function playSan(chess: Chess, san: string): Move | null {
  try {
    return chess.move(san);
  } catch {
    return null;
  }
}

function moodForVerdict(verdict: MoveEvent['verdict']): PieceMood {
  switch (verdict) {
    case 'HEROIC_EXECUTION':
      return 'smug';
    case 'MORAL_REFUSAL':
      return 'defiant';
    case 'DESERTION_MUTINY':
      return 'mutinous';
    case 'COMPLIANT_EXECUTION':
    case 'FATALISTIC_COMPLIANCE':
    case 'QUIET_QUITTING':
      return 'idle';
    default: {
      const unexpected: never = verdict;
      return unexpected;
    }
  }
}

function panicCause(
  trigger: Extract<MatchEvent, { t: 'PANIC_ONSET' }>['trigger'],
): string {
  switch (trigger) {
    case 'king_danger':
      return 'the king is in danger';
    case 'dread':
      return 'capture looks close';
    default: {
      const unexpected: never = trigger;
      return unexpected;
    }
  }
}

function witnessCause(
  appraisal: Extract<MatchEvent, { t: 'DESERTION_WITNESS' }>['appraisal'],
): string {
  switch (appraisal) {
    case 'brave':
      return 'the leaving was called brave';
    case 'coward':
      return 'the leaving was called cowardice';
    default: {
      const unexpected: never = appraisal;
      return unexpected;
    }
  }
}

function castleRookFlight(move: Move): { from: Square; to: Square } | null {
  if (!move.isKingsideCastle() && !move.isQueensideCastle()) return null;
  const rank = move.from.charAt(1);
  const fromFile = move.isKingsideCastle() ? 'h' : 'a';
  const toFile = move.isKingsideCastle() ? 'f' : 'd';
  const from = asSquare(`${fromFile}${rank}`);
  const to = asSquare(`${toFile}${rank}`);
  if (from === null || to === null) return null;
  return { from, to };
}

function capturedSquare(move: Move): Square | null {
  if (move.captured === undefined) return null;
  if (!move.isEnPassant()) return move.to;
  return asSquare(`${move.to.charAt(0)}${move.from.charAt(1)}`);
}

function relocate(board: BoardView, pieceId: string, to: string): void {
  const previous = board.squareById.get(pieceId);
  if (previous !== undefined && board.idBySquare.get(previous) === pieceId) {
    board.idBySquare.delete(previous);
  }
  board.squareById.set(pieceId, to);
  board.idBySquare.set(to, pieceId);
}

function drop(board: BoardView, pieceId: string): void {
  const previous = board.squareById.get(pieceId);
  if (previous !== undefined && board.idBySquare.get(previous) === pieceId) {
    board.idBySquare.delete(previous);
  }
  board.squareById.delete(pieceId);
}

/** Same turn flip and en-passant clear as `LivingBoard.cedeTurn`. */
function cedeTurn(board: BoardView): void {
  const fields = board.chess.fen().split(' ');
  fields[1] = fields[1] === 'w' ? 'b' : 'w';
  fields[3] = '-';
  board.chess = new Chess(fields.join(' '));
}

function withdrawNonKing(board: BoardView, pieceId: string): void {
  if (board.roleById.get(pieceId) === 'King') return;
  const square = board.squareById.get(pieceId);
  if (square === undefined) return;
  const boardSquare = asSquare(square);
  if (boardSquare === null) return;
  if (board.chess.get(boardSquare)?.type === 'k') return;
  board.chess.remove(boardSquare);
  drop(board, pieceId);
}

function asSquare(square: string): Square | null {
  return SQUARE.test(square) ? (square as Square) : null;
}
