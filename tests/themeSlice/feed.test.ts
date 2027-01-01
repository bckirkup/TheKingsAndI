import { describe, expect, it } from 'vitest';

import type { MatchEvent } from '../../src/psychology';
import type { PresentationEvent } from '../../src/ui/themeSlice/contract';
import {
  createWebSocketFeed,
  projectMatchLog,
  type ProjectionPiece,
  type SocketLike,
} from '../../src/ui/themeSlice/feed';

const CAPTURE_FEN = '4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1';
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const CASTLE_FEN = '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1';

const SCORE_LEAK = /trust is|T_i|permille/;

describe('projectMatchLog', () => {
  it('projects one move and the capture that followed it', () => {
    const events = [
      move({
        ply: 1,
        san: 'Nxe5',
        pieceId: 'w-knight',
        verdict: 'COMPLIANT_EXECUTION',
      }),
      {
        t: 'CAPTURE',
        ply: 1,
        victim: 'b-pawn',
        by: 'w-knight',
      },
    ] satisfies readonly MatchEvent[];
    const seed = captureSeed();

    const first = projectMatchLog(events, seed);
    const second = projectMatchLog(events, seed);

    expect(second).toEqual(first);
    expect(first).toEqual([
      {
        type: 'move',
        ply: 1,
        san: 'Nxe5',
        pieceId: 'w-knight',
        from: 'f3',
        to: 'e5',
        mood: 'idle',
      },
      {
        type: 'capture',
        ply: 1,
        attackerId: 'w-knight',
        victimId: 'b-pawn',
        from: 'f3',
        square: 'e5',
      },
    ]);
  });

  it('replays the reply after a ceded turn', () => {
    const seed = {
      fen: 'k7/8/8/8/8/8/7P/R3K3 w - - 0 1',
      pieces: [
        piece('b-king', 'King', 'b', 'a8'),
        piece('w-pawn', 'Pawn', 'w', 'h2'),
        piece('w-rook', 'Rook', 'w', 'a1'),
        piece('w-king', 'King', 'w', 'e1'),
      ],
    };
    const projected = projectMatchLog(
      [
        desertion('w-pawn', 1),
        {
          t: 'KING_EXPOSED_TURN_CEDED',
          ply: 1,
          exposedKingId: 'b-king',
          attackerSide: 'w',
        },
        move({
          ply: 2,
          san: 'Kb8',
          pieceId: 'b-king',
          verdict: 'COMPLIANT_EXECUTION',
        }),
      ],
      seed,
    );
    expect(projected.map((event) => event.type)).toEqual(['mutiny', 'move']);
    expect(projected[1]).toMatchObject({
      type: 'move',
      san: 'Kb8',
      from: 'a8',
      to: 'b8',
    });
  });

  it('keeps the turn after a hope event', () => {
    const projected = projectMatchLog(
      [
        move({
          ply: 1,
          san: 'e4',
          pieceId: 'w-pawn',
          verdict: 'COMPLIANT_EXECUTION',
        }),
        {
          t: 'HOPE_REKINDLED',
          ply: 1,
          pieceId: 'w-pawn',
          object: 'promotion',
          prospect: 1,
        },
        move({
          ply: 2,
          san: 'c5',
          pieceId: 'b-pawn',
          verdict: 'COMPLIANT_EXECUTION',
        }),
      ],
      {
        fen: START_FEN,
        pieces: [
          piece('w-king', 'King', 'w', 'e1'),
          piece('w-pawn', 'Pawn', 'w', 'e2'),
          piece('b-king', 'King', 'b', 'e8'),
          piece('b-pawn', 'Pawn', 'b', 'c7'),
        ],
      },
    );
    expect(projected.map((event) => event.type)).toEqual(['move', 'move']);
  });

  it('emits no capture when the last move was a different ply or mover', () => {
    const seed = captureSeed();
    const played = move({
      ply: 1,
      san: 'Nxe5',
      pieceId: 'w-knight',
      verdict: 'COMPLIANT_EXECUTION',
    });
    const wrongPly = projectMatchLog(
      [played, { t: 'CAPTURE', ply: 2, victim: 'b-pawn', by: 'w-knight' }],
      seed,
    );
    const wrongMover = projectMatchLog(
      [played, { t: 'CAPTURE', ply: 1, victim: 'b-pawn', by: 'b-king' }],
      seed,
    );

    expect(wrongPly.map((event) => event.type)).toEqual(['move']);
    expect(wrongMover.map((event) => event.type)).toEqual(['move']);
  });

  it('moves the castled rook so the king can enter the rook square', () => {
    const projected = projectMatchLog(
      [
        move({
          ply: 1,
          san: 'O-O',
          pieceId: 'w-king',
          verdict: 'COMPLIANT_EXECUTION',
        }),
        desertion('w-rook-h', 2),
        move({
          ply: 3,
          san: 'Ke7',
          pieceId: 'b-king',
          verdict: 'COMPLIANT_EXECUTION',
        }),
        move({
          ply: 4,
          san: 'Kf1',
          pieceId: 'w-king',
          verdict: 'COMPLIANT_EXECUTION',
        }),
      ],
      castleSeed(),
    );

    expect(projected[0]).toEqual({
      type: 'move',
      ply: 1,
      san: 'O-O',
      pieceId: 'w-king',
      from: 'e1',
      to: 'g1',
      mood: 'idle',
    });
    expect(projected[1]).toMatchObject({
      type: 'mutiny',
      pieceId: 'w-rook-h',
      phase: 'desert',
    });
    const kingStep = projected[3];
    expect(kingStep).toMatchObject({
      type: 'move',
      pieceId: 'w-king',
      from: 'g1',
      to: 'f1',
    });
  });

  it('maps verdicts onto moods and keeps the compliant family idle', () => {
    const idleVerdicts = [
      'COMPLIANT_EXECUTION',
      'FATALISTIC_COMPLIANCE',
      'QUIET_QUITTING',
    ] as const;
    const idleMoves = idleVerdicts.map((verdict) => openingMove(verdict));
    expect(idleMoves[0]).toEqual(idleMoves[1]);
    expect(idleMoves[1]).toEqual(idleMoves[2]);
    expect(idleMoves[0]).toMatchObject({ type: 'move', mood: 'idle' });

    expect(openingMove('HEROIC_EXECUTION')).toMatchObject({ mood: 'smug' });
    expect(openingMove('MORAL_REFUSAL')).toMatchObject({ mood: 'defiant' });
    expect(openingMove('DESERTION_MUTINY')).toMatchObject({
      mood: 'mutinous',
    });
  });

  it('names refusal, desertion, witness, and panic without their scores', () => {
    const projected = projectMatchLog(
      [
        {
          t: 'REFUSAL',
          ply: 2,
          pieceId: 'w-knight',
          utility: 4242,
          threshold: 4242,
          perceivedValue: 4242,
          obviousness: 4242,
        },
        desertion('w-knight', 3, 5151),
        {
          t: 'DESERTION_WITNESS',
          ply: 3,
          witnessId: 'w-pawn',
          deserterId: 'w-knight',
          appraisal: 'brave',
          witnessOwnValue: 5151,
        },
        {
          t: 'DESERTION_WITNESS',
          ply: 3,
          witnessId: 'b-king',
          deserterId: 'w-knight',
          appraisal: 'coward',
          witnessOwnValue: 5151,
        },
        {
          t: 'PANIC_ONSET',
          ply: 4,
          side: 'w',
          trigger: 'king_danger',
          dreading: ['w-knight', 'w-king'],
          fielded: 4242,
        },
      ],
      roomSeed(),
    );

    expect(projected).toEqual([
      {
        type: 'mutiny',
        pieceId: 'w-knight',
        phase: 'shiver',
        cause: 'the piece refused the order',
      },
      {
        type: 'mutiny',
        pieceId: 'w-knight',
        phase: 'back_turn',
        cause: 'the piece refused the order',
      },
      {
        type: 'mutiny',
        pieceId: 'w-knight',
        phase: 'refuse',
        cause: 'the piece refused the order',
      },
      {
        type: 'mood',
        pieceId: 'w-knight',
        mood: 'defiant',
        cause: 'the piece refused the order',
      },
      {
        type: 'mutiny',
        pieceId: 'w-knight',
        phase: 'desert',
        cause: 'the piece left after refusing the order',
      },
      {
        type: 'knowledge',
        pieceId: 'w-pawn',
        band: 'rumor',
        cause: 'the leaving was called brave',
      },
      {
        type: 'knowledge',
        pieceId: 'b-king',
        band: 'rumor',
        cause: 'the leaving was called cowardice',
      },
      {
        type: 'mood',
        pieceId: 'w-knight',
        mood: 'panicked',
        cause: 'the king is in danger',
      },
      {
        type: 'mood',
        pieceId: 'w-king',
        mood: 'panicked',
        cause: 'the king is in danger',
      },
    ]);
    expect(JSON.stringify(projected)).not.toMatch(SCORE_LEAK);
    expect(JSON.stringify(projected)).not.toContain('4242');
    expect(JSON.stringify(projected)).not.toContain('5151');
  });

  it('keeps dread and a larger fielded count on the same cause', () => {
    const small = panic('dread', 2);
    const large = panic('dread', 4242);
    expect(large).toEqual(small);
    expect(small).toEqual([
      {
        type: 'mood',
        pieceId: 'w-knight',
        mood: 'panicked',
        cause: 'capture looks close',
      },
    ]);
    expect(panic('king_danger', 2)[0]).toMatchObject({
      cause: 'the king is in danger',
    });
  });

  it('names mourning without the grief load', () => {
    const projected = projectMatchLog(
      [
        {
          t: 'GRIEF_MOURNING',
          ply: 8,
          pieceId: 'w-pawn',
          mournedId: 'w-knight',
          cause: 'captured',
          weekOrMatch: 4242,
        },
      ],
      roomSeed(),
    );
    expect(projected).toEqual([
      {
        type: 'mourn',
        pieceId: 'w-pawn',
        mournedId: 'w-knight',
        cause: 'a captured comrade is mourned',
      },
    ]);
    expect(JSON.stringify(projected)).not.toContain('4242');
  });

  it('leaves the king on the board when the king deserts', () => {
    const projected = projectMatchLog(
      [
        desertion('w-king', 1, 5151),
        move({
          ply: 2,
          san: 'Rf1',
          pieceId: 'w-rook-h',
          verdict: 'COMPLIANT_EXECUTION',
        }),
      ],
      castleSeed(),
    );

    expect(projected[0]).toEqual({
      type: 'mutiny',
      pieceId: 'w-king',
      phase: 'desert',
      cause: 'the piece left after refusing the order',
    });
    expect(projected[1]).toEqual({
      type: 'move',
      ply: 2,
      san: 'Rf1',
      pieceId: 'w-rook-h',
      from: 'h1',
      to: 'f1',
      mood: 'idle',
    });
  });

  it('emits nothing for a trust delta of any size', () => {
    const fields = ['T_i', 'M_i', 'B_i', 'tauBenev'] as const;
    const deltas = [1, 50, 4242];
    for (const field of fields) {
      for (const delta of deltas) {
        expect(
          projectMatchLog(
            [{ t: 'PSYCH_DELTA', ply: 1, pieceId: 'w-pawn', field, delta }],
            roomSeed(),
          ),
        ).toEqual([]);
      }
    }
  });

  it('drops an illegal san and still plays the next legal move', () => {
    const events = [
      move({
        ply: 1,
        san: 'e5',
        pieceId: 'w-pawn',
        verdict: 'HEROIC_EXECUTION',
        panicPermille: 4242,
      }),
      move({
        ply: 2,
        san: 'e4',
        pieceId: 'w-pawn',
        verdict: 'COMPLIANT_EXECUTION',
      }),
    ] satisfies readonly MatchEvent[];

    expect(() => projectMatchLog(events, openingSeed())).not.toThrow();
    const projected = projectMatchLog(events, openingSeed());
    expect(projected.map((event) => event.type)).toEqual(['mood', 'move']);
    expect(projected[0]).toMatchObject({
      type: 'mood',
      pieceId: 'w-pawn',
      mood: 'smug',
    });
    const mood = projected[0];
    if (mood?.type !== 'mood') throw new Error('expected a mood');
    expect(mood.cause).not.toMatch(/\d/);
    expect(mood.cause).not.toMatch(SCORE_LEAK);
    expect(projected[1]).toEqual({
      type: 'move',
      ply: 2,
      san: 'e4',
      pieceId: 'w-pawn',
      from: 'e2',
      to: 'e4',
      mood: 'idle',
    });
  });

  it('keeps scores off override, signal, observation, promotion, and relief', () => {
    const projected = projectMatchLog(
      [
        {
          t: 'OVERRIDE',
          ply: 1,
          pieceId: 'w-knight',
          san: 'Nxe5',
          pieceTrustDelta: 4242,
          authorityGain: 4242,
        },
        {
          t: 'COSTLY_SIGNAL',
          ply: 1,
          pieceId: 'w-king',
          kind: 'king_endangerment',
          trustCredit: 6363,
        },
        {
          t: 'ABILITY_OBSERVATION',
          ply: 1,
          pieceId: 'w-knight',
          vindicated: true,
          delta: 6363,
        },
        {
          t: 'ABILITY_OBSERVATION',
          ply: 2,
          pieceId: 'w-pawn',
          vindicated: false,
          delta: 6363,
        },
        {
          t: 'PROMOTION',
          ply: 3,
          pieceId: 'w-pawn',
          fromRole: 'Pawn',
          toRole: 'Queen',
        },
        {
          t: 'RELIEF',
          ply: 4,
          pieceId: 'w-knight',
          priorRiskPermille: 4242,
          riskPermille: 5151,
        },
        {
          t: 'PSYCH_DELTA',
          ply: 4,
          pieceId: 'w-pawn',
          field: 'T_i',
          delta: 4242,
        },
      ],
      roomSeed(),
    );

    expect(projected).toEqual([
      {
        type: 'mood',
        pieceId: 'w-knight',
        mood: 'defiant',
        cause: 'the order was insisted',
      },
      {
        type: 'loyalty',
        pieceId: 'w-king',
        band: 'loyal',
        cause: 'a costly signal was seen',
      },
      {
        type: 'knowledge',
        pieceId: 'w-knight',
        band: 'sure',
        cause: 'the call was borne out',
      },
      {
        type: 'knowledge',
        pieceId: 'w-pawn',
        band: 'rumor',
        cause: 'the call was not borne out',
      },
      {
        type: 'mood',
        pieceId: 'w-pawn',
        mood: 'smug',
        cause: 'the pawn reached the last rank',
      },
      {
        type: 'promote',
        pieceId: 'w-pawn',
        cause: 'the pawn reached the last rank',
      },
      {
        type: 'mood',
        pieceId: 'w-knight',
        mood: 'idle',
        cause: 'the feared line passed',
      },
    ]);
    const encoded = JSON.stringify(projected);
    expect(encoded).not.toMatch(SCORE_LEAK);
    expect(encoded).not.toContain('4242');
    expect(encoded).not.toContain('5151');
    expect(encoded).not.toContain('6363');
  });

  it('ignores signal kind and trust credit', () => {
    const kinds = [
      'king_endangerment',
      'declined_sacrifice',
      'retained_piece',
      'avenged_capture',
    ] as const;
    const projected = kinds.map((kind, index) =>
      projectMatchLog(
        [
          {
            t: 'COSTLY_SIGNAL',
            ply: 1,
            pieceId: 'w-king',
            kind,
            trustCredit: index * 6363,
          },
        ],
        roomSeed(),
      ),
    );
    expect(projected[1]).toEqual(projected[0]);
    expect(projected[2]).toEqual(projected[0]);
    expect(projected[3]).toEqual(projected[0]);
    expect(projected[0]).toEqual([
      {
        type: 'loyalty',
        pieceId: 'w-king',
        band: 'loyal',
        cause: 'a costly signal was seen',
      },
    ]);
  });
});

describe('createWebSocketFeed', () => {
  it('delivers a quip and drops a smuggled score and a fragment', () => {
    const socket = new FakeSocket();
    const feed = createWebSocketFeed(socket);
    const seen: { seq: number; event: PresentationEvent }[] = [];
    feed.subscribe((envelope) => {
      seen.push(envelope);
    });

    socket.emit(
      JSON.stringify({
        seq: 7,
        event: { type: 'quip', pieceId: 'w-knight', quipId: 'move_line' },
      }),
    );
    socket.emit(
      JSON.stringify({
        seq: 1,
        event: {
          type: 'capture',
          trust: -35,
          ply: 1,
          attackerId: 'w-knight',
          victimId: 'b-pawn',
          from: 'f3',
          square: 'e5',
        },
      }),
    );
    socket.emit('{');
    socket.emit({ trust: 6363 });

    expect(seen).toEqual([
      {
        seq: 7,
        event: { type: 'quip', pieceId: 'w-knight', quipId: 'move_line' },
      },
    ]);
    expect(feed.dropped()).toBe(3);

    feed.dispose();
    expect(socket.closed).toBe(1);
    expect(socket.messageListeners()).toBe(0);
    socket.emit(
      JSON.stringify({
        seq: 8,
        event: { type: 'quip', pieceId: 'w-knight', quipId: 'move_line' },
      }),
    );
    expect(seen).toHaveLength(1);
    expect(feed.dropped()).toBe(3);
  });
});

function openingMove(verdict: MoveEventVerdict): PresentationEvent | undefined {
  const [event] = projectMatchLog(
    [
      move({
        ply: 1,
        san: 'e4',
        pieceId: 'w-pawn',
        verdict,
      }),
    ],
    openingSeed(),
  );
  return event;
}

function panic(trigger: 'dread' | 'king_danger', fielded: number) {
  return projectMatchLog(
    [
      {
        t: 'PANIC_ONSET',
        ply: 1,
        side: 'w',
        trigger,
        dreading: ['w-knight'],
        fielded,
      },
    ],
    roomSeed(),
  );
}

type MoveEventVerdict = Extract<MatchEvent, { t: 'MOVE' }>['verdict'];

function move(input: {
  readonly ply: number;
  readonly san: string;
  readonly pieceId: string;
  readonly verdict: MoveEventVerdict;
  readonly panicPermille?: number;
}): MatchEvent {
  return {
    t: 'MOVE',
    ply: input.ply,
    san: input.san,
    pieceId: input.pieceId,
    verdict: input.verdict,
    ...(input.panicPermille === undefined
      ? {}
      : { panicPermille: input.panicPermille }),
  };
}

function desertion(pieceId: string, ply: number, uStay = 1): MatchEvent {
  return {
    t: 'DESERTION',
    ply,
    pieceId,
    refusedMove: 'e4',
    uStay,
    uDesert: uStay,
    departureKind: 'first',
  };
}

function piece(
  pieceId: string,
  role: ProjectionPiece['role'],
  side: ProjectionPiece['side'],
  square: string,
): ProjectionPiece {
  return { pieceId, role, side, square };
}

function captureSeed() {
  return {
    fen: CAPTURE_FEN,
    pieces: [
      piece('w-king', 'King', 'w', 'e1'),
      piece('w-knight', 'Knight', 'w', 'f3'),
      piece('b-king', 'King', 'b', 'e8'),
      piece('b-pawn', 'Pawn', 'b', 'e5'),
    ],
  };
}

function openingSeed() {
  return {
    fen: START_FEN,
    pieces: [
      piece('w-king', 'King', 'w', 'e1'),
      piece('w-pawn', 'Pawn', 'w', 'e2'),
      piece('b-king', 'King', 'b', 'e8'),
    ],
  };
}

function roomSeed() {
  return {
    fen: '4k3/8/8/8/8/5N2/P7/4K3 w - - 0 1',
    pieces: [
      piece('w-king', 'King', 'w', 'e1'),
      piece('w-knight', 'Knight', 'w', 'f3'),
      piece('w-pawn', 'Pawn', 'w', 'a2'),
      piece('b-king', 'King', 'b', 'e8'),
    ],
  };
}

function castleSeed() {
  return {
    fen: CASTLE_FEN,
    pieces: [
      piece('w-king', 'King', 'w', 'e1'),
      piece('w-rook-a', 'Rook', 'w', 'a1'),
      piece('w-rook-h', 'Rook', 'w', 'h1'),
      piece('b-king', 'King', 'b', 'e8'),
    ],
  };
}

class FakeSocket implements SocketLike {
  private readonly listeners = new Map<
    'message' | 'open' | 'error' | 'close',
    Set<(event: { readonly data?: unknown }) => void>
  >();
  closed = 0;

  addEventListener(
    type: 'message' | 'open' | 'error' | 'close',
    listener: (event: { readonly data?: unknown }) => void,
  ): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(
    type: 'message' | 'open' | 'error' | 'close',
    listener: (event: { readonly data?: unknown }) => void,
  ): void {
    this.listeners.get(type)?.delete(listener);
  }

  close(): void {
    this.closed += 1;
  }

  messageListeners(): number {
    return this.listeners.get('message')?.size ?? 0;
  }

  emit(data: unknown): void {
    const event = { data };
    for (const listener of this.listeners.get('message') ?? []) {
      listener(event);
    }
  }
}
