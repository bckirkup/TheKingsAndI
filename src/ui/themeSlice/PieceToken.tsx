import { useState } from 'react';

import {
  resolveThemeAssetUrl,
  type PieceMood,
  type PieceRoleName,
} from './contract';

export interface PieceTokenProps {
  readonly pieceId: string;
  readonly role: PieceRoleName;
  readonly mood: PieceMood;
  readonly color: string;
  readonly badge: string;
  readonly onBoard: boolean;
  readonly side: 'w' | 'b';
  readonly asset: string;
  readonly setId: string;
}

/**
 * Draws the theme mood image when it loads. Falls back to a silhouette if the
 * file is missing, so a pack can land one world at a time.
 */
export function PieceToken({
  pieceId,
  role,
  mood,
  color,
  badge,
  onBoard,
  side,
  asset,
  setId,
}: PieceTokenProps): JSX.Element {
  const src = asset === '' ? '' : resolveThemeAssetUrl(setId, asset, side);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showArt = src !== '' && failedSrc !== src;
  return (
    <span
      className="piece-token"
      data-testid="piece-token"
      data-piece-id={pieceId}
      data-mood={mood}
      data-role={role}
      data-on-board={onBoard ? 'true' : 'false'}
      data-side={side}
      data-art={showArt ? 'image' : 'silhouette'}
    >
      {showArt ? (
        <img
          className="piece-token__art"
          src={src}
          alt=""
          draggable={false}
          onError={() => {
            setFailedSrc(src);
          }}
        />
      ) : (
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <circle
            cx="32"
            cy="32"
            r="29"
            fill={side === 'w' ? '#f4efe4' : '#24180f'}
            stroke={side === 'w' ? '#3a2a1c' : '#f4efe4'}
            strokeWidth="3"
          />
          <g
            stroke={side === 'w' ? '#f7f1e4' : '#1a120c'}
            strokeWidth="4"
            strokeLinejoin="round"
          >
            <RoleShape role={role} color={color} />
          </g>
        </svg>
      )}
      <span className="piece-token__badge">{badge}</span>
    </span>
  );
}

function RoleShape({
  role,
  color,
}: {
  readonly role: PieceRoleName;
  readonly color: string;
}): JSX.Element {
  switch (role) {
    case 'King':
      return (
        <g>
          <rect x="28" y="6" width="8" height="52" fill={color} />
          <rect x="12" y="20" width="40" height="8" fill={color} />
        </g>
      );
    case 'Queen':
      return (
        <g>
          <polygon points="8,46 20,14 32,46" fill={color} />
          <polygon points="20,46 32,8 44,46" fill={color} />
          <polygon points="32,46 44,14 56,46" fill={color} />
          <rect x="10" y="46" width="44" height="8" fill={color} />
        </g>
      );
    case 'Rook':
      return (
        <g>
          <rect x="14" y="28" width="36" height="26" fill={color} />
          <rect x="14" y="14" width="10" height="16" fill={color} />
          <rect x="27" y="14" width="10" height="16" fill={color} />
          <rect x="40" y="14" width="10" height="16" fill={color} />
        </g>
      );
    case 'Bishop':
      return <polygon points="32,6 54,58 10,58" fill={color} />;
    case 'Knight':
      return (
        <polygon
          points="16,56 16,36 24,30 20,18 30,10 42,12 46,22 38,26 52,34 48,56"
          fill={color}
        />
      );
    case 'Pawn':
      return (
        <g>
          <circle cx="32" cy="22" r="12" fill={color} />
          <rect x="28" y="34" width="8" height="20" fill={color} />
          <rect x="20" y="54" width="24" height="6" fill={color} />
        </g>
      );
    default: {
      const neverRole: never = role;
      return neverRole;
    }
  }
}
