import { Chess, type Square } from 'chess.js';

export interface TableMoveResult {
  readonly fen: string;
  readonly san: string;
  readonly from: string;
  readonly to: string;
}

export function startingFen(): string {
  return new Chess().fen();
}

export function pieceAt(
  fen: string,
  square: string,
): { readonly side: 'w' | 'b'; readonly role: string } | null {
  const chess = new Chess(fen);
  const piece = chess.get(square as Square);
  if (piece === undefined) return null;
  return { side: piece.color, role: roleName(piece.type) };
}

export function occupiedSquares(fen: string): readonly {
  readonly square: string;
  readonly side: 'w' | 'b';
  readonly role: string;
}[] {
  const chess = new Chess(fen);
  const found: {
    square: string;
    side: 'w' | 'b';
    role: string;
  }[] = [];
  for (const row of chess.board()) {
    for (const piece of row) {
      if (piece === null) continue;
      found.push({
        square: piece.square,
        side: piece.color,
        role: roleName(piece.type),
      });
    }
  }
  return found;
}

export function legalDestinations(
  fen: string,
  from: string,
): readonly string[] {
  const chess = new Chess(fen);
  return chess
    .moves({ square: from as Square, verbose: true })
    .map((move) => move.to);
}

export function applyTableMove(
  fen: string,
  from: string,
  to: string,
): TableMoveResult | null {
  const chess = new Chess(fen);
  try {
    const played = chess.move({
      from: from as Square,
      to: to as Square,
      promotion: 'q',
    });
    return { fen: chess.fen(), san: played.san, from, to };
  } catch {
    return null;
  }
}

export function sideToMove(fen: string): 'w' | 'b' {
  return new Chess(fen).turn();
}

function roleName(type: string): string {
  switch (type) {
    case 'k':
      return 'King';
    case 'q':
      return 'Queen';
    case 'r':
      return 'Rook';
    case 'b':
      return 'Bishop';
    case 'n':
      return 'Knight';
    case 'p':
      return 'Pawn';
    default:
      return 'Piece';
  }
}
