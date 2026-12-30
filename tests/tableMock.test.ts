import { describe, expect, it } from 'vitest';

import { frozenSpriteUrl } from '../src/ui/tableMock/archive';
import {
  allTableSquares,
  isLightSquare,
  paintOrder,
  pieceAnchor,
} from '../src/ui/tableMock/layout';
import { moodForSquare, pieceConversation } from '../src/ui/tableMock/mockCast';
import {
  applyTableMove,
  legalDestinations,
  occupiedSquares,
  startingFen,
} from '../src/ui/tableMock/tableRules';

describe('table mock board', () => {
  it('covers every square once, with a1 dark and nearer ranks painted later', () => {
    const squares = allTableSquares();
    expect(squares).toHaveLength(64);
    expect(new Set(squares).size).toBe(64);
    expect(isLightSquare('a1')).toBe(false);
    expect(isLightSquare('h1')).toBe(true);
    expect(paintOrder('a1')).toBeGreaterThan(paintOrder('a8'));
    expect(paintOrder('h1')).toBeGreaterThan(paintOrder('a1'));
    expect(pieceAnchor('a1')).toEqual({ leftPct: 0, topPct: 87.5 });
    expect(pieceAnchor('h8')).toEqual({ leftPct: 87.5, topPct: 0 });
    expect(pieceAnchor('e2').topPct).toBeGreaterThan(pieceAnchor('e7').topPct);
  });

  it('opens with sixteen pieces a side and lets a pawn step forward', () => {
    const start = startingFen();
    expect(occupiedSquares(start)).toHaveLength(32);
    expect(legalDestinations(start, 'e2')).toEqual(
      expect.arrayContaining(['e3', 'e4']),
    );
    expect(legalDestinations(start, 'e2')).toHaveLength(2);
    const stepped = applyTableMove(start, 'e2', 'e4');
    expect(stepped?.san).toBe('e4');
    expect(
      occupiedSquares(stepped?.fen ?? start).some(
        (piece) => piece.square === 'e4',
      ),
    ).toBe(true);
    expect(applyTableMove(start, 'e2', 'e5')).toBeNull();
  });

  it('loads frozen prototype art and keeps piece talk qualitative', () => {
    expect(frozenSpriteUrl('w', 'King', 'idle')).toBe(
      '/assets/archive/blender-e2-prototype/regimental_1776/white-king-idle.png',
    );
    expect(moodForSquare('e2', 'Pawn')).toBe('defiant');
    expect(moodForSquare('a2', 'Pawn')).toBe('idle');
    const lines = pieceConversation('Pawn', 'e2', 'defiant');
    expect(lines.join(' ')).toMatch(/refuse/i);
    expect(lines.join(' ')).not.toMatch(/\bT_i\b|\b\d{2,}\b/);
  });
});
