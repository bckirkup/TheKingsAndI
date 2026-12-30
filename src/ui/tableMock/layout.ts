/**
 * Edge-down board geometry. Rank 1 is the near edge; file a is left.
 * Screen Y grows downward. No timers and no Math.random.
 */

export const TABLE_FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const TABLE_RANKS = [8, 7, 6, 5, 4, 3, 2, 1] as const;

export type TableSquare =
  `${(typeof TABLE_FILES)[number]}${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;

export function allTableSquares(): TableSquare[] {
  const squares: TableSquare[] = [];
  for (const rank of TABLE_RANKS) {
    for (const file of TABLE_FILES) {
      squares.push(`${file}${rank}`);
    }
  }
  return squares;
}

export function squareFileIndex(square: string): number {
  return square.charCodeAt(0) - 'a'.charCodeAt(0);
}

export function squareRankIndex(square: string): number {
  return Number.parseInt(square.charAt(1), 10);
}

/** Nearer ranks sit lower on the screen, so they paint after farther ranks. */
export function paintOrder(square: string): number {
  return (9 - squareRankIndex(square)) * 8 + squareFileIndex(square);
}

export function isLightSquare(square: string): boolean {
  return (squareFileIndex(square) + squareRankIndex(square)) % 2 === 0;
}

/** Board tilt used by the table mock. Pieces counter-rotate by the same angle. */
export const TABLE_TILT_DEG = 58;

export function pieceAnchor(square: string): {
  readonly leftPct: number;
  readonly topPct: number;
} {
  return {
    leftPct: squareFileIndex(square) * 12.5,
    topPct: (8 - squareRankIndex(square)) * 12.5,
  };
}
