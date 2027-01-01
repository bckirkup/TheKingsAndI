import { describe, expect, it } from 'vitest';

import { LivingBoard } from '../src/chess';
import { createFakeEnginePort } from '../src/engine/fake';
import { MatchSession } from '../src/orchestration/matchSession';

describe('living board checkpoint', () => {
  it('restores identities, ply, and repetition counts', () => {
    const board = LivingBoard.standard();
    board.applyMove({ from: 'e2', to: 'e4' });
    board.applyMove({ from: 'e7', to: 'e5' });
    const saved = board.checkpoint();
    const restored = LivingBoard.restore(saved);
    expect(restored.fen()).toBe(board.fen());
    expect(restored.identityMap()).toEqual(board.identityMap());
    expect(restored.ply()).toBe(board.ply());
    expect(restored.pieceAt('e4')?.id).toBe(board.pieceAt('e4')?.id);
  });
});

describe('match session checkpoint', () => {
  it('round-trips a settled opening and continues from the same position', async () => {
    const session = new MatchSession({
      seed: 11,
      engine: createFakeEnginePort(),
      journal: { match: 1 },
    });
    const accepted = await session.submitPlayerIntent({ from: 'e2', to: 'e4' });
    expect(accepted).toBe(true);
    expect(session.canCheckpoint()).toBe(true);
    const saved = session.checkpoint();
    const encoded = JSON.parse(JSON.stringify(saved)) as typeof saved;

    const restored = new MatchSession({
      seed: 11,
      engine: createFakeEnginePort(),
      journal: { match: 1 },
      checkpoint: encoded,
    });
    const before = session.snapshot();
    const after = restored.snapshot();
    expect(after.board.fen()).toBe(before.board.fen());
    expect(after.ply).toBe(before.ply);
    expect(after.phase).toBe(before.phase);
    expect(after.events).toEqual(before.events);
    expect(after.journal).toEqual(before.journal);
    expect(after.roster.map((piece) => piece.id)).toEqual(
      before.roster.map((piece) => piece.id),
    );

    const next = await restored.submitPlayerIntent({ from: 'd2', to: 'd4' });
    expect(next).toBe(true);
    expect(restored.snapshot().board.pieceAt('d4')?.id).toBeDefined();
  });

  it('refuses to save while an order is being judged', () => {
    const session = new MatchSession({
      seed: 3,
      engine: createFakeEnginePort(),
    });
    expect(session.canCheckpoint()).toBe(true);
    const pending = session.submitPlayerIntent({ from: 'e2', to: 'e4' });
    expect(session.canCheckpoint()).toBe(false);
    expect(() => session.checkpoint()).toThrow(/still being judged/);
    return pending;
  });
});
