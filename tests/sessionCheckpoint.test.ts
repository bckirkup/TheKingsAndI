import { describe, expect, it } from 'vitest';

import { LivingBoard } from '../src/chess';
import { createFakeEnginePort } from '../src/engine/fake';
import type { EnginePort } from '../src/engine/types';
import { MatchSession } from '../src/orchestration/matchSession';

function holdOpponentSearch(inner: EnginePort): {
  readonly port: EnginePort;
  readonly bind: (session: MatchSession) => void;
  readonly release: () => void;
} {
  let session: MatchSession | undefined;
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const holdIfOpponent = async (): Promise<void> => {
    if (session !== undefined && session.snapshot().board.turn() === 'b') {
      await gate;
    }
  };
  return {
    port: {
      determinismId: inner.determinismId,
      async evaluate(fen, depth, evalProfile) {
        await holdIfOpponent();
        return inner.evaluate(fen, depth, evalProfile);
      },
      async multiPvAt(fen, depth) {
        await holdIfOpponent();
        if (inner.multiPvAt === undefined) {
          throw new Error('fake engine is missing multiPvAt');
        }
        return inner.multiPvAt(fen, depth);
      },
      async multiPvAtMax(fen) {
        await holdIfOpponent();
        if (inner.multiPvAtMax === undefined) {
          throw new Error('fake engine is missing multiPvAtMax');
        }
        return inner.multiPvAtMax(fen);
      },
      async bestAt(fen, depth) {
        await holdIfOpponent();
        if (inner.bestAt === undefined) {
          throw new Error('fake engine is missing bestAt');
        }
        return inner.bestAt(fen, depth);
      },
    },
    bind: (next) => {
      session = next;
    },
    release: () => release(),
  };
}

async function waitForBlackToMove(session: MatchSession): Promise<void> {
  for (let step = 0; step < 50; step += 1) {
    if (session.snapshot().board.turn() === 'b') return;
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  }
  throw new Error('player move never ceded the turn');
}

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

  it('refuses to save while the opponent is still answering', async () => {
    const held = holdOpponentSearch(createFakeEnginePort());
    const session = new MatchSession({
      seed: 5,
      engine: held.port,
    });
    held.bind(session);
    const pending = session.submitPlayerIntent({ from: 'e2', to: 'e4' });
    await waitForBlackToMove(session);
    expect(session.snapshot().phase).toBe('playing');
    expect(session.canCheckpoint()).toBe(false);
    expect(() => session.checkpoint()).toThrow(/still being judged/);
    held.release();
    expect(await pending).toBe(true);
    expect(session.canCheckpoint()).toBe(true);
  });

  it('finishes an opponent ply left open by an older save', async () => {
    const held = holdOpponentSearch(createFakeEnginePort());
    const session = new MatchSession({
      seed: 5,
      engine: held.port,
    });
    held.bind(session);
    const pending = session.submitPlayerIntent({ from: 'e2', to: 'e4' });
    await waitForBlackToMove(session);
    const midBoard = session.snapshot().board.checkpoint();
    held.release();
    expect(await pending).toBe(true);
    const settled = session.checkpoint();
    const restored = new MatchSession({
      seed: 5,
      engine: createFakeEnginePort(),
      checkpoint: {
        ...settled,
        board: midBoard,
        phase: 'playing',
        ply: 1,
      },
    });
    expect(restored.snapshot().board.turn()).toBe('b');
    expect(restored.canCheckpoint()).toBe(false);
    await restored.settleRestoredTurn();
    expect(restored.snapshot().board.turn()).toBe('w');
    expect(restored.canCheckpoint()).toBe(true);
  });
});
