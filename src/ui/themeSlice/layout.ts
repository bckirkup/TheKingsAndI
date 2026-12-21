/**
 * Board geometry for the theme studio.
 * Rank 1 is the bottom edge and file a is the left. Screen Y grows downward.
 * No timers and no Math.random: the same arguments always return the same point.
 */

const STACK_GAP_PX = 8;
const DOCK_INSET_PX = 8;

export function placeBubble(input: {
  readonly square: string;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly boardPx: number;
  readonly bubbleWidthPx: number;
  readonly bubbleHeightPx: number;
  readonly stackIndex: number;
}): { readonly leftPx: number; readonly topPx: number } {
  const center = pieceCenter(
    input.square,
    input.boardPx,
    input.anchorX,
    input.anchorY,
  );
  const gap = input.bubbleHeightPx + STACK_GAP_PX;
  if (center === null) {
    // Illegal squares dock at the top-left and stack downward.
    return {
      leftPx: clampOrigin(DOCK_INSET_PX, input.bubbleWidthPx, input.boardPx),
      topPx: clampOrigin(
        DOCK_INSET_PX + input.stackIndex * gap,
        input.bubbleHeightPx,
        input.boardPx,
      ),
    };
  }
  // Centered on the piece. The top edge sits one bubble-height above the
  // center, then one more gap for each bubble already stacked there.
  return {
    leftPx: clampOrigin(
      center.x - input.bubbleWidthPx / 2,
      input.bubbleWidthPx,
      input.boardPx,
    ),
    topPx: clampOrigin(
      center.y - input.bubbleHeightPx - input.stackIndex * gap,
      input.bubbleHeightPx,
      input.boardPx,
    ),
  };
}

/**
 * Pixel offset where a lunge starts. The piece is already drawn on `to`,
 * so the offset points back toward `from` by one step on each changed axis.
 * A move that gained rank starts below the destination (positive y).
 */
export function lungeOffset(
  from: string,
  to: string,
  travelPx: number,
): { readonly x: number; readonly y: number } {
  const start = parseSquare(from);
  const end = parseSquare(to);
  if (start === null || end === null) return { x: 0, y: 0 };
  return {
    x: Math.sign(start.file - end.file) * travelPx,
    y: Math.sign(end.rank - start.rank) * travelPx,
  };
}

const PARTICLE_STEPS: readonly (readonly [number, number])[] = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

/** Eight fixed directions. Index 8 repeats index 0 one ring further out. */
export function particleOffset(
  index: number,
  spreadPx: number,
): { readonly x: number; readonly y: number } {
  const stepIndex = Number.isFinite(index) ? Math.trunc(index) : 0;
  const normalized = stepIndex > 0 ? stepIndex : 0;
  const direction = PARTICLE_STEPS[normalized % PARTICLE_STEPS.length];
  if (direction === undefined) return { x: 0, y: 0 };
  const stepX = direction[0];
  const stepY = direction[1];
  if (stepX === undefined || stepY === undefined) return { x: 0, y: 0 };
  const ring = Math.floor(normalized / PARTICLE_STEPS.length) + 1;
  return { x: stepX * ring * spreadPx, y: stepY * ring * spreadPx };
}

/** Top-left of a legal square, or null when the square cannot be placed. */
export function squareOrigin(
  square: string,
  boardPx: number,
): {
  readonly leftPx: number;
  readonly topPx: number;
  readonly sizePx: number;
} | null {
  const parsed = parseSquare(square);
  if (parsed === null) return null;
  const sizePx = boardPx / 8;
  return {
    leftPx: parsed.file * sizePx,
    topPx: (8 - parsed.rank) * sizePx,
    sizePx,
  };
}

function pieceCenter(
  square: string,
  boardPx: number,
  anchorX: number,
  anchorY: number,
): { readonly x: number; readonly y: number } | null {
  const origin = squareOrigin(square, boardPx);
  if (origin === null) return null;
  return {
    x: origin.leftPx + origin.sizePx / 2 + anchorX,
    y: origin.topPx + origin.sizePx / 2 + anchorY,
  };
}

function parseSquare(
  square: string,
): { readonly file: number; readonly rank: number } | null {
  if (square.length !== 2) return null;
  const file = square.charCodeAt(0) - 97;
  const rank = square.charCodeAt(1) - 48;
  if (file < 0 || file > 7 || rank < 1 || rank > 8) return null;
  return { file, rank };
}

function clampOrigin(origin: number, size: number, boardPx: number): number {
  const room = boardPx - size;
  if (!(room > 0)) return 0;
  if (origin < 0) return 0;
  if (origin > room) return room;
  return origin;
}
