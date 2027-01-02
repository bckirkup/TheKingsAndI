import { describe, expect, it } from 'vitest';

import {
  openingStudioSeed,
  seedFromBoard,
  studioFromMatch,
} from '../../src/app/liveMatchStudio';
import { LivingBoard } from '../../src/chess';
import type { MatchEvent } from '../../src/psychology';

describe('live match studio', () => {
  it('keeps a quiet move on the destination and speaks the mover line', () => {
    const board = LivingBoard.standard();
    const seed = seedFromBoard(board);
    const pawn = board.pieceAt('e2');
    if (pawn === undefined) throw new Error('missing e2 pawn');
    board.applySan('e4');
    const events: MatchEvent[] = [
      {
        t: 'MOVE',
        ply: 1,
        san: 'e4',
        pieceId: pawn.id,
        verdict: 'COMPLIANT_EXECUTION',
      },
    ];
    const state = studioFromMatch({
      seed,
      events,
      board,
      observation: [],
      playerSide: 'w',
    });
    const moved = state.pieces.find((piece) => piece.id === pawn.id);
    expect(moved?.square).toBe('e4');
    expect(moved?.onBoard).toBe(true);
    expect(state.speech.map((item) => item.quipId)).toEqual(['move_line']);
  });

  it('does not leave two on-board pieces on the capture square', () => {
    const board = LivingBoard.fromFen('4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1');
    const seed = seedFromBoard(board);
    const knight = board.pieceAt('f3');
    const pawn = board.pieceAt('e5');
    if (knight === undefined || pawn === undefined) {
      throw new Error('capture position is missing a piece');
    }
    board.applySan('Nxe5');
    const events: MatchEvent[] = [
      {
        t: 'MOVE',
        ply: 1,
        san: 'Nxe5',
        pieceId: knight.id,
        verdict: 'HEROIC_EXECUTION',
      },
      {
        t: 'CAPTURE',
        ply: 1,
        victim: pawn.id,
        by: knight.id,
      },
    ];
    const state = studioFromMatch({
      seed,
      events,
      board,
      observation: [],
      playerSide: 'w',
    });
    const occupied = state.pieces
      .filter((piece) => piece.onBoard)
      .map((piece) => piece.square);
    expect(new Set(occupied).size).toBe(occupied.length);
    expect(state.pieces.find((piece) => piece.id === knight.id)?.square).toBe(
      'e5',
    );
    expect(state.pieces.find((piece) => piece.id === pawn.id)?.onBoard).toBe(
      false,
    );
    expect(state.shakeToken).toBe(1);
    expect(state.speech.map((item) => item.quipId)).toEqual([
      'move_line',
      'capture_blow',
    ]);
  });

  it('maps only the observed trust band onto loyalty', () => {
    const board = LivingBoard.standard();
    const seed = seedFromBoard(board);
    const white = board.piecesOf('w')[0];
    const black = board.piecesOf('b')[0];
    if (white === undefined || black === undefined) {
      throw new Error('standard board is empty');
    }
    const state = studioFromMatch({
      seed,
      events: [],
      board,
      observation: [
        {
          id: white.id,
          role: 'Pawn',
          trust: 'hostile',
          morale: 'low',
          trauma: 'clear',
          affinities: [],
          classHeat: [],
        },
      ],
      playerSide: 'w',
    });
    expect(state.pieces.find((piece) => piece.id === white.id)?.loyalty).toBe(
      'hostile',
    );
    expect(state.pieces.find((piece) => piece.id === black.id)?.loyalty).toBe(
      'wary',
    );
  });

  it('does not speak an enemy witness appraisal', () => {
    const board = LivingBoard.standard();
    const seed = seedFromBoard(board);
    const enemy = board.piecesOf('b')[0];
    if (enemy === undefined) throw new Error('missing enemy piece');
    const events: MatchEvent[] = [
      {
        t: 'DESERTION_WITNESS',
        ply: 1,
        witnessId: enemy.id,
        deserterId: enemy.id,
        appraisal: 'coward',
        witnessOwnValue: 12,
      },
    ];
    const state = studioFromMatch({
      seed,
      events,
      board,
      observation: [],
      playerSide: 'w',
    });
    expect(state.speech).toEqual([]);
    expect(state.pieces.find((piece) => piece.id === enemy.id)?.knowledge).toBe(
      'sure',
    );
  });

  it('replays opening battle-chat moves from the starting seed after resume', () => {
    const opening = openingStudioSeed('w', undefined);
    const board = LivingBoard.standard();
    const pawn = board.pieceAt('e2');
    if (pawn === undefined) throw new Error('missing e2 pawn');
    board.applySan('e4');
    const events: MatchEvent[] = [
      {
        t: 'MOVE',
        ply: 1,
        san: 'e4',
        pieceId: pawn.id,
        verdict: 'COMPLIANT_EXECUTION',
      },
    ];
    const restoredSeed = seedFromBoard(board);
    const fromOpening = studioFromMatch({
      seed: opening,
      events,
      board,
      observation: [],
      playerSide: 'w',
    });
    const fromRestored = studioFromMatch({
      seed: restoredSeed,
      events,
      board,
      observation: [],
      playerSide: 'w',
    });
    expect(opening.fen).toBe(LivingBoard.standard().fen());
    expect(
      fromOpening.pieces.find((piece) => piece.id === pawn.id)?.square,
    ).toBe('e4');
    expect(
      fromRestored.pieces.find((piece) => piece.id === pawn.id)?.square,
    ).toBe('e4');
    expect(fromOpening.speech.map((item) => item.quipId)).toEqual([
      'move_line',
    ]);
    expect(fromRestored.speech.map((item) => item.quipId)).not.toEqual([
      'move_line',
    ]);
  });
});
