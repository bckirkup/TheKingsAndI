import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { describe, expect, it } from 'vitest';

import { PieceToken } from '../../src/ui/themeSlice/PieceToken';
import {
  applyPresentation,
  EMPTY_STUDIO,
  parseThemeManifest,
  quipById,
  roleTheme,
  visibleSpeech,
} from '../../src/ui/themeSlice/contract';
import { captureScript, mutinyScript } from '../../src/ui/themeSlice/feed';
import {
  lungeOffset,
  particleOffset,
  ghostShift,
  placeBubble,
  separateBubbles,
  speechOnBoard,
  squareOrigin,
} from '../../src/ui/themeSlice/layout';
import type {
  PieceMood,
  PieceRoleName,
} from '../../src/ui/themeSlice/contract';

describe('bubble placement', () => {
  it('keeps corner bubbles inside the board', () => {
    const boardPx = 560;
    const bubbleWidthPx = 160;
    const bubbleHeightPx = 72;
    for (const square of ['a1', 'h8'] as const) {
      for (const anchor of [-24, 0, 24] as const) {
        for (const stackIndex of [0, 1, 2] as const) {
          const placed = placeBubble({
            square,
            anchorX: anchor,
            anchorY: anchor,
            boardPx,
            bubbleWidthPx,
            bubbleHeightPx,
            stackIndex,
          });
          expect(placed.leftPx).toBeGreaterThanOrEqual(0);
          expect(placed.topPx).toBeGreaterThanOrEqual(0);
          expect(placed.leftPx + bubbleWidthPx).toBeLessThanOrEqual(boardPx);
          expect(placed.topPx + bubbleHeightPx).toBeLessThanOrEqual(boardPx);
          expect(Number.isFinite(placed.leftPx)).toBe(true);
          expect(Number.isFinite(placed.topPx)).toBe(true);
        }
      }
    }
  });

  it('stacks higher bubbles further up on an unclamped square', () => {
    const bubbleHeightPx = 24;
    const tops = [0, 1, 2].map(
      (stackIndex) =>
        placeBubble({
          square: 'e4',
          anchorX: 0,
          anchorY: 0,
          boardPx: 560,
          bubbleWidthPx: 40,
          bubbleHeightPx,
          stackIndex,
        }).topPx,
    );
    const top0 = tops[0];
    const top1 = tops[1];
    const top2 = tops[2];
    if (top0 === undefined || top1 === undefined || top2 === undefined) {
      throw new Error('expected three stack positions');
    }
    expect(new Set(tops).size).toBe(3);
    expect(top0).toBeGreaterThan(top1);
    expect(top1).toBeGreaterThan(top2);
    expect(top0 - top1).toBeGreaterThanOrEqual(bubbleHeightPx);
    expect(top1 - top2).toBeGreaterThanOrEqual(bubbleHeightPx);
  });

  it('moves an unclamped bubble with anchorX by the full step', () => {
    const boardPx = 560;
    const bubbleWidthPx = 40;
    const anchorStep = 16;
    const base = placeBubble({
      square: 'e4',
      anchorX: 0,
      anchorY: 0,
      boardPx,
      bubbleWidthPx,
      bubbleHeightPx: 24,
      stackIndex: 0,
    });
    const shifted = placeBubble({
      square: 'e4',
      anchorX: anchorStep,
      anchorY: 0,
      boardPx,
      bubbleWidthPx,
      bubbleHeightPx: 24,
      stackIndex: 0,
    });
    expect(base.leftPx).toBeGreaterThan(anchorStep);
    expect(base.leftPx + bubbleWidthPx).toBeLessThan(boardPx - anchorStep);
    expect(shifted.leftPx + bubbleWidthPx).toBeLessThanOrEqual(boardPx);
    expect(shifted.leftPx - base.leftPx).toBeGreaterThanOrEqual(anchorStep);
  });

  it('shifts a taken piece off the capturer and back onto the board at the h-file', () => {
    expect(ghostShift(true, 0, 70, 560)).toBe(0);
    const peek = ghostShift(false, 210, 70, 560);
    const edge = ghostShift(false, 490, 70, 560);
    expect(peek).toBe(70);
    expect(edge).toBe(-70);
    expect(210 + 70 + peek).toBeLessThanOrEqual(560);
    expect(490 + edge).toBeGreaterThanOrEqual(0);
  });

  it('keeps the bubble off the piece square, including the top rank', () => {
    const boardPx = 560;
    const bubbleWidthPx = 160;
    const bubbleHeightPx = 72;
    for (const square of ['e4', 'a1', 'h8'] as const) {
      const piece = squareOrigin(square, boardPx);
      if (piece === null) throw new Error(`missing ${square}`);
      const bubble = placeBubble({
        square,
        anchorX: 0,
        anchorY: 0,
        boardPx,
        bubbleWidthPx,
        bubbleHeightPx,
        stackIndex: 0,
      });
      const overlaps =
        bubble.leftPx < piece.leftPx + piece.sizePx &&
        bubble.leftPx + bubbleWidthPx > piece.leftPx &&
        bubble.topPx < piece.topPx + piece.sizePx &&
        bubble.topPx + bubbleHeightPx > piece.topPx;
      expect(overlaps).toBe(false);
    }
  });

  it('separates bubbles that clamping would pile on the same edge', () => {
    const boardPx = 560;
    const widthPx = 196;
    const heightPx = 96;
    const piled = { leftPx: 0, topPx: -40 };
    const placed = separateBubbles(
      [piled, piled, piled],
      widthPx,
      heightPx,
      boardPx,
    );
    expect(placed).toHaveLength(3);
    for (let index = 0; index < placed.length; index += 1) {
      const bubble = placed[index];
      if (bubble === undefined) throw new Error('missing bubble');
      expect(bubble.leftPx).toBeGreaterThanOrEqual(0);
      expect(bubble.topPx).toBeGreaterThanOrEqual(0);
      expect(bubble.leftPx + widthPx).toBeLessThanOrEqual(boardPx);
      expect(bubble.topPx + heightPx).toBeLessThanOrEqual(boardPx);
      for (
        let otherIndex = index + 1;
        otherIndex < placed.length;
        otherIndex += 1
      ) {
        const other = placed[otherIndex];
        if (other === undefined) throw new Error('missing other bubble');
        const overlaps =
          bubble.leftPx < other.leftPx + widthPx &&
          bubble.leftPx + widthPx > other.leftPx &&
          bubble.topPx < other.topPx + heightPx &&
          bubble.topPx + heightPx > other.topPx;
        expect(overlaps).toBe(false);
      }
    }
    const alone = separateBubbles(
      [{ leftPx: 180, topPx: 200 }],
      widthPx,
      heightPx,
      boardPx,
    );
    expect(alone).toEqual([{ leftPx: 180, topPx: 200 }]);
  });

  it('moves speech off a phone-width board and keeps it on a desk board', () => {
    expect(speechOnBoard(327, 196)).toBe(false);
    expect(speechOnBoard(480, 196)).toBe(true);
    expect(speechOnBoard(560, 196)).toBe(true);
  });

  it('keeps debrief lines apart on a phone-width board', () => {
    const boardPx = 560;
    const widthPx = 196;
    const heightPx = 96;
    for (const setId of ['regimental_1776', 'classic_staunton'] as const) {
      const manifest = parseThemeManifest(
        JSON.parse(
          readFileSync(`public/assets/themes/${setId}/manifest.json`, 'utf8'),
        ) as unknown,
      );
      for (const script of [captureScript(), mutinyScript()]) {
        let state = EMPTY_STUDIO;
        for (const event of script) state = applyPresentation(state, event);
        const visible = visibleSpeech(state.speech, manifest.speech.maxVisible);
        const stacked = new Map<string, number>();
        const preferred = visible.flatMap((item) => {
          const speaker = state.pieces.find(
            (piece) => piece.id === item.pieceId,
          );
          if (speaker === undefined) return [];
          const theme = roleTheme(manifest, speaker.role);
          if (quipById(theme, item.quipId) === null) return [];
          const stackIndex = stacked.get(item.square) ?? 0;
          stacked.set(item.square, stackIndex + 1);
          return [
            placeBubble({
              square: item.square,
              anchorX: theme.anchor.x,
              anchorY: theme.anchor.y,
              boardPx,
              bubbleWidthPx: widthPx,
              bubbleHeightPx: heightPx,
              stackIndex,
            }),
          ];
        });
        const obstacles = state.pieces.flatMap((piece) => {
          const origin = squareOrigin(piece.square, boardPx);
          if (origin === null) return [];
          return [
            {
              leftPx: origin.leftPx,
              topPx: origin.topPx,
              widthPx: origin.sizePx,
              heightPx: origin.sizePx,
            },
          ];
        });
        const placed = separateBubbles(
          preferred,
          widthPx,
          heightPx,
          boardPx,
          obstacles,
        );
        expect(placed.length).toBe(preferred.length);
        expect(placed.length).toBeGreaterThan(1);
        for (let index = 0; index < placed.length; index += 1) {
          const bubble = placed[index];
          if (bubble === undefined) throw new Error('missing bubble');
          expect(bubble.leftPx).toBeGreaterThanOrEqual(0);
          expect(bubble.topPx).toBeGreaterThanOrEqual(0);
          expect(bubble.leftPx + widthPx).toBeLessThanOrEqual(boardPx);
          expect(bubble.topPx + heightPx).toBeLessThanOrEqual(boardPx);
          for (
            let otherIndex = index + 1;
            otherIndex < placed.length;
            otherIndex += 1
          ) {
            const other = placed[otherIndex];
            if (other === undefined) throw new Error('missing other bubble');
            const hit =
              bubble.leftPx < other.leftPx + widthPx &&
              bubble.leftPx + widthPx > other.leftPx &&
              bubble.topPx < other.topPx + heightPx &&
              bubble.topPx + heightPx > other.topPx;
            expect(hit).toBe(false);
          }
        }
      }
    }
  });

  it('puts rank 1 below rank 8 and file a left of file h', () => {
    const boardPx = 560;
    const a1 = placeBubble({
      square: 'a1',
      anchorX: 0,
      anchorY: 0,
      boardPx,
      bubbleWidthPx: 40,
      bubbleHeightPx: 24,
      stackIndex: 0,
    });
    const h8 = placeBubble({
      square: 'h8',
      anchorX: 0,
      anchorY: 0,
      boardPx,
      bubbleWidthPx: 40,
      bubbleHeightPx: 24,
      stackIndex: 0,
    });
    expect(a1.topPx - h8.topPx).toBeGreaterThan(boardPx / 2);
    expect(h8.leftPx - a1.leftPx).toBeGreaterThan(boardPx / 2);
    const originA1 = squareOrigin('a1', boardPx);
    const originH8 = squareOrigin('h8', boardPx);
    expect(originA1).not.toBeNull();
    expect(originH8).not.toBeNull();
    if (originA1 === null || originH8 === null) return;
    expect(originA1.topPx).toBeGreaterThan(originH8.topPx);
    expect(originA1.leftPx).toBeLessThan(originH8.leftPx);
    expect(squareOrigin('', boardPx)).toBeNull();
  });

  it('docks an illegal square at the top-left and stacks it downward', () => {
    const bubbleHeightPx = 24;
    const bubbleWidthPx = 40;
    const dock = placeBubble({
      square: '',
      anchorX: 12,
      anchorY: -4,
      boardPx: 560,
      bubbleWidthPx,
      bubbleHeightPx,
      stackIndex: 0,
    });
    const stacked = placeBubble({
      square: 'z9',
      anchorX: 0,
      anchorY: 0,
      boardPx: 560,
      bubbleWidthPx,
      bubbleHeightPx,
      stackIndex: 1,
    });
    expect(dock).toEqual({ leftPx: 8, topPx: 8 });
    expect(stacked.leftPx).toBe(dock.leftPx);
    expect(stacked.topPx - dock.topPx).toBe(bubbleHeightPx + 8);
    expect(stacked.topPx + bubbleHeightPx).toBeLessThanOrEqual(560);
  });
});

describe('lunge and particle offsets', () => {
  it('starts a rank-gaining lunge below and file-losing lunge to the right', () => {
    const forward = lungeOffset('f3', 'e5', 18);
    const back = lungeOffset('e5', 'f3', 18);
    expect(forward).toEqual({ x: 18, y: 18 });
    expect(Math.sign(back.x)).toBe(-Math.sign(forward.x));
    expect(Math.sign(back.y)).toBe(-Math.sign(forward.y));
    expect(Math.abs(back.x)).toBe(Math.abs(forward.x));
    expect(Math.abs(back.y)).toBe(Math.abs(forward.y));

    const travels = [6, 18, 30];
    const magnitudes = travels.map(
      (travel) => lungeOffset('f3', 'e5', travel).x,
    );
    const ordered = [...magnitudes].sort((left, right) => left - right);
    expect(magnitudes).toEqual(ordered);
    const low = magnitudes[0];
    const high = magnitudes[magnitudes.length - 1];
    if (low === undefined || high === undefined) {
      throw new Error('expected a travel sweep');
    }
    expect(high - low).toBeGreaterThanOrEqual(20);
    expect(lungeOffset('e4', 'e4', 18)).toEqual({ x: 0, y: 0 });
    for (const offset of [forward, back]) {
      expect(Number.isFinite(offset.x)).toBe(true);
      expect(Number.isFinite(offset.y)).toBe(true);
    }
  });

  it('steps particles along fixed directions without a draw', () => {
    const right = particleOffset(0, 10);
    const downRight = particleOffset(1, 10);
    const separation =
      Math.abs(right.x - downRight.x) + Math.abs(right.y - downRight.y);
    expect(separation).toBeGreaterThanOrEqual(10);
    const doubled = particleOffset(8, 10);
    expect(Math.max(Math.abs(doubled.x), Math.abs(doubled.y))).toBeGreaterThan(
      Math.max(Math.abs(right.x), Math.abs(right.y)),
    );
    expect(Math.abs(doubled.x)).toBe(Math.abs(right.x) * 2);
    expect(doubled.y).toBe(right.y);
    for (const index of [0, 1, 7, 8, 9]) {
      const point = particleOffset(index, 10);
      expect(Number.isFinite(point.x)).toBe(true);
      expect(Number.isFinite(point.y)).toBe(true);
    }
    expect(particleOffset(8, 10)).toEqual(particleOffset(8, 10));
    expect(particleOffset(3, 10)).toEqual(particleOffset(3, 10));
  });
});

describe('piece token', () => {
  it('paints the mood color and badge into the markup', () => {
    const cases: readonly {
      readonly role: PieceRoleName;
      readonly mood: PieceMood;
      readonly color: string;
      readonly badge: string;
    }[] = [
      { role: 'Knight', mood: 'idle', color: '#112233', badge: 'Idle' },
      { role: 'Knight', mood: 'smug', color: '#445566', badge: 'Smug' },
      { role: 'Pawn', mood: 'defiant', color: '#778899', badge: 'Defiant' },
    ];
    const markup = cases.map((item) =>
      renderToStaticMarkup(
        createElement(PieceToken, {
          pieceId: 'w-knight',
          role: item.role,
          mood: item.mood,
          color: item.color,
          badge: item.badge,
          onBoard: item.mood !== 'defiant',
          side: 'w',
          asset: '',
          setId: 'classic_staunton',
        }),
      ),
    );
    expect(new Set(markup).size).toBe(cases.length);
    markup.forEach((html, index) => {
      const item = cases[index];
      if (item === undefined) throw new Error('missing token case');
      expect(html).toContain(item.badge);
      expect(html).toContain(item.color);
      expect(html).toContain('data-testid="piece-token"');
    });
    const king = renderToStaticMarkup(
      createElement(PieceToken, {
        pieceId: 'w-king',
        role: 'King',
        mood: 'idle',
        color: '#abcdef',
        badge: 'Mark',
        onBoard: true,
        side: 'w',
        asset: '',
        setId: 'classic_staunton',
      }),
    );
    const pawn = renderToStaticMarkup(
      createElement(PieceToken, {
        pieceId: 'w-pawn',
        role: 'Pawn',
        mood: 'idle',
        color: '#abcdef',
        badge: 'Mark',
        onBoard: true,
        side: 'b',
        asset: '',
        setId: 'classic_staunton',
      }),
    );
    expect(king).toContain('data-side="w"');
    expect(pawn).toContain('data-side="b"');
    expect(king).toContain('#f7f1e4');
    expect(pawn).toContain('#1a120c');
    expect(king).toContain('#f4efe4');
    expect(pawn).toContain('#24180f');
    expect(king).not.toBe(pawn);
    expect(king).toContain('Mark');
    expect(pawn).toContain('Mark');
  });

  it('draws the mood image when an asset path is supplied', () => {
    const html = renderToStaticMarkup(
      createElement(PieceToken, {
        pieceId: 'w-king',
        role: 'King',
        mood: 'idle',
        color: '#abcdef',
        badge: 'At ease',
        onBoard: true,
        side: 'w',
        asset: '/assets/packs/classic_staunton/{side}-king-idle.png',
        setId: 'classic_staunton',
      }),
    );
    expect(html).toContain(
      'src="/assets/packs/classic_staunton/white-king-idle.png"',
    );
    expect(html).toContain('data-art="image"');
    expect(html).toContain('At ease');
  });
});
