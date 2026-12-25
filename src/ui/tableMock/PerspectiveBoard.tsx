import type { CSSProperties } from 'react';

import { frozenSpriteUrl } from './archive';
import {
  TABLE_TILT_DEG,
  allTableSquares,
  isLightSquare,
  paintOrder,
  pieceAnchor,
  squareFileIndex,
  squareRankIndex,
} from './layout';
import { moodForSquare, statusForSquare } from './mockCast';
import { occupiedSquares } from './tableRules';

export interface PerspectiveBoardProps {
  readonly fen: string;
  readonly selected: string | null;
  readonly legal: readonly string[];
  readonly lastMove: readonly [string, string] | null;
  readonly onSquare: (square: string) => void;
}

export function PerspectiveBoard({
  fen,
  selected,
  legal,
  lastMove,
  onSquare,
}: PerspectiveBoardProps): JSX.Element {
  const pieces = occupiedSquares(fen)
    .slice()
    .sort((left, right) => paintOrder(left.square) - paintOrder(right.square));

  return (
    <div
      className="table-stage"
      data-testid="perspective-board"
      style={
        { '--table-tilt': `${String(TABLE_TILT_DEG)}deg` } as CSSProperties
      }
    >
      <div
        className="table-board"
        role="grid"
        aria-label="Chess board, near edge down"
      >
        <div className="table-squares">
          {allTableSquares().map((square) => {
            const file = squareFileIndex(square);
            const rank = squareRankIndex(square);
            const classes = [
              'table-square',
              isLightSquare(square)
                ? 'table-square--light'
                : 'table-square--dark',
              selected === square ? 'table-square--selected' : '',
              legal.includes(square) ? 'table-square--legal' : '',
              lastMove !== null &&
              (lastMove[0] === square || lastMove[1] === square)
                ? 'table-square--last'
                : '',
            ]
              .filter((part) => part !== '')
              .join(' ');
            return (
              <button
                key={square}
                type="button"
                className={classes}
                style={{
                  gridColumn: file + 1,
                  gridRow: 9 - rank,
                }}
                aria-label={square}
                data-square={square}
                onClick={() => onSquare(square)}
              >
                {file === 0 ? (
                  <span className="table-square__rank">{rank}</span>
                ) : null}
                {rank === 1 ? (
                  <span className="table-square__file">{square.charAt(0)}</span>
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="table-pieces">
          {pieces.map((piece) => {
            const mood = moodForSquare(piece.square, piece.role);
            const anchor = pieceAnchor(piece.square);
            return (
              <button
                key={`${piece.square}-${piece.role}`}
                type="button"
                className="table-piece"
                style={{
                  left: `${String(anchor.leftPct)}%`,
                  top: `${String(anchor.topPct)}%`,
                  zIndex: 10 + paintOrder(piece.square),
                }}
                aria-label={`${piece.role} on ${piece.square}`}
                data-square={piece.square}
                data-facing="player"
                onClick={() => onSquare(piece.square)}
              >
                <span className="table-piece__shadow" />
                <img
                  src={frozenSpriteUrl(piece.side, piece.role, mood)}
                  alt=""
                  draggable={false}
                />
                {selected === piece.square ||
                statusForSquare(piece.square) !== 'Steady' ? (
                  <span className="table-piece__marker">
                    {statusForSquare(piece.square)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
