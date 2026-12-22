/**
 * Board geometry for the theme studio.
 * Rank 1 is the bottom edge and file a is the left. Screen Y grows downward.
 * No timers and no Math.random: the same arguments always return the same point.
 */

const STACK_GAP_PX = 8;
const DOCK_INSET_PX = 8;
const PIECE_BUBBLE_GAP_PX = 6;

export function placeBubble(input: {
  readonly square: string;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly boardPx: number;
  readonly bubbleWidthPx: number;
  readonly bubbleHeightPx: number;
  readonly stackIndex: number;
}): { readonly leftPx: number; readonly topPx: number } {
  const origin = squareOrigin(input.square, input.boardPx);
  const gap = input.bubbleHeightPx + STACK_GAP_PX;
  if (origin === null) {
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
  const left =
    origin.leftPx + origin.sizePx / 2 - input.bubbleWidthPx / 2 + input.anchorX;
  // Sit fully above the square. A rank-8 piece has no room there, so the
  // bubble drops below the square instead of covering the token.
  const aboveTop =
    origin.topPx -
    PIECE_BUBBLE_GAP_PX -
    input.bubbleHeightPx -
    input.stackIndex * gap +
    input.anchorY;
  const belowTop =
    origin.topPx +
    origin.sizePx +
    PIECE_BUBBLE_GAP_PX +
    input.stackIndex * gap +
    input.anchorY;
  return {
    leftPx: clampOrigin(left, input.bubbleWidthPx, input.boardPx),
    topPx: clampOrigin(
      aboveTop >= 0 ? aboveTop : belowTop,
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

/**
 * A taken piece shares its square with the capturer. Shift the ghost
 * sideways so the token still reads, and flip the shift on the h-file
 * so it stays on the board.
 */
export function ghostShift(
  onBoard: boolean,
  leftPx: number,
  sizePx: number,
  boardPx: number,
): number {
  if (onBoard) return 0;
  if (leftPx + sizePx * 2 <= boardPx) return sizePx;
  return -sizePx;
}

/**
 * A phone-width board cannot hold a readable bubble beside the pieces.
 * Below this width the lines stack under the board instead.
 */
export function speechOnBoard(boardPx: number, bubbleWidthPx: number): boolean {
  return boardPx >= bubbleWidthPx + 160;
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

function parseSquare(
  square: string,
): { readonly file: number; readonly rank: number } | null {
  if (square.length !== 2) return null;
  const file = square.charCodeAt(0) - 97;
  const rank = square.charCodeAt(1) - 48;
  if (file < 0 || file > 7 || rank < 1 || rank > 8) return null;
  return { file, rank };
}

export interface BubbleRect {
  readonly leftPx: number;
  readonly topPx: number;
  readonly widthPx: number;
  readonly heightPx: number;
}

/**
 * Keep a stack of bubbles inside the board and off one another.
 * Clamping alone piles every bubble that wanted to leave the top edge
 * onto the same origin. Each later bubble tries the preferred spot, then
 * a short list of vertical and horizontal shifts, and takes the first
 * that does not intersect a bubble already placed.
 */
export function separateBubbles(
  preferred: readonly { readonly leftPx: number; readonly topPx: number }[],
  widthPx: number,
  heightPx: number,
  boardPx: number,
  obstacles: readonly BubbleRect[] = [],
): { readonly leftPx: number; readonly topPx: number }[] {
  const gap = heightPx + STACK_GAP_PX;
  const shifts: readonly (readonly [number, number])[] = [
    [0, 0],
    [0, gap],
    [0, -gap],
    [0, gap * 2],
    [0, -gap * 2],
    [widthPx + STACK_GAP_PX, 0],
    [-(widthPx + STACK_GAP_PX), 0],
    [0, gap * 3],
  ];
  const placed: BubbleRect[] = obstacles.map((obstacle) => ({ ...obstacle }));
  const result: { leftPx: number; topPx: number }[] = [];
  for (const spot of preferred) {
    let chosen = {
      leftPx: clampOrigin(spot.leftPx, widthPx, boardPx),
      topPx: clampOrigin(spot.topPx, heightPx, boardPx),
    };
    let settled = false;
    for (const [dx, dy] of shifts) {
      const candidate = {
        leftPx: clampOrigin(spot.leftPx + dx, widthPx, boardPx),
        topPx: clampOrigin(spot.topPx + dy, heightPx, boardPx),
      };
      const rect: BubbleRect = {
        leftPx: candidate.leftPx,
        topPx: candidate.topPx,
        widthPx,
        heightPx,
      };
      if (!placed.some((other) => intersects(rect, other))) {
        chosen = candidate;
        settled = true;
        break;
      }
    }
    if (!settled) {
      const scanned = scanFreeSlot(widthPx, heightPx, boardPx, placed);
      if (scanned !== null) chosen = scanned;
    }
    placed.push({
      leftPx: chosen.leftPx,
      topPx: chosen.topPx,
      widthPx,
      heightPx,
    });
    result.push(chosen);
  }
  return result;
}

/** Last resort on a narrow board: walk the board for a slot that fits. */
function scanFreeSlot(
  widthPx: number,
  heightPx: number,
  boardPx: number,
  placed: readonly BubbleRect[],
): { readonly leftPx: number; readonly topPx: number } | null {
  const maxLeft = Math.max(0, boardPx - widthPx);
  const maxTop = Math.max(0, boardPx - heightPx);
  for (let topPx = 0; topPx <= maxTop; topPx += 8) {
    for (let leftPx = 0; leftPx <= maxLeft; leftPx += 8) {
      const rect: BubbleRect = { leftPx, topPx, widthPx, heightPx };
      if (!placed.some((other) => intersects(rect, other))) {
        return { leftPx, topPx };
      }
    }
  }
  return null;
}

function intersects(left: BubbleRect, right: BubbleRect): boolean {
  return (
    left.leftPx < right.leftPx + right.widthPx &&
    left.leftPx + left.widthPx > right.leftPx &&
    left.topPx < right.topPx + right.heightPx &&
    left.topPx + left.heightPx > right.topPx
  );
}

function clampOrigin(origin: number, size: number, boardPx: number): number {
  const room = boardPx - size;
  if (!(room > 0)) return 0;
  if (origin < 0) return 0;
  if (origin > room) return room;
  return origin;
}
