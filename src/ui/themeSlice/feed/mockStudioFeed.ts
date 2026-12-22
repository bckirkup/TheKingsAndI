import type {
  PresentationEnvelope,
  PresentationEvent,
  PresentationPiece,
  StudioFeed,
} from '../contract';

/** Gap between studio beats. Lunge plus hitstop must finish inside it. */
export const STUDIO_BEAT_MS = 560;

const CAPTURE_FEN = '4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1';
const MUTINY_FEN = '4k3/8/8/8/8/8/P7/1N2K3 w - - 0 1';

/**
 * Scripted presentation beats for the studio.
 * Quip ids are the required ids in `REQUIRED_QUIPS`. Causes name an act
 * and never carry a score.
 */
export function captureScript(): readonly PresentationEvent[] {
  return [
    snapshot(CAPTURE_FEN, [
      piece('w-king', 'King', 'w', 'e1', 'idle', 'loyal', 'sure'),
      piece('w-knight', 'Knight', 'w', 'f3', 'idle', 'loyal', 'sure'),
      piece('b-king', 'King', 'b', 'e8', 'idle', 'wary', 'sure'),
      piece('b-pawn', 'Pawn', 'b', 'e5', 'defiant', 'hostile', 'rumor'),
    ]),
    {
      type: 'quip',
      pieceId: 'w-knight',
      quipId: 'move_line',
    },
    {
      type: 'mood',
      pieceId: 'w-knight',
      mood: 'smug',
      cause: 'the knight likes the look of the capture',
    },
    {
      type: 'move',
      ply: 1,
      san: 'Nxe5',
      pieceId: 'w-knight',
      from: 'f3',
      to: 'e5',
      mood: 'smug',
    },
    {
      type: 'quip',
      pieceId: 'b-pawn',
      quipId: 'captured_cry',
    },
    {
      type: 'quip',
      pieceId: 'w-knight',
      quipId: 'capture_blow',
    },
    {
      type: 'capture',
      ply: 1,
      attackerId: 'w-knight',
      victimId: 'b-pawn',
      from: 'f3',
      square: 'e5',
    },
    {
      type: 'loyalty',
      pieceId: 'b-king',
      band: 'wary',
      cause: 'the king watched one of his own taken',
    },
    {
      type: 'debrief',
      title: 'After the capture',
      lines: [
        { pieceId: 'w-knight', quipId: 'debrief_line' },
        { pieceId: 'b-king', quipId: 'debrief_line' },
      ],
    },
  ];
}

export function mutinyScript(): readonly PresentationEvent[] {
  return [
    snapshot(MUTINY_FEN, [
      piece('w-king', 'King', 'w', 'e1', 'idle', 'wary', 'sure'),
      piece('w-knight', 'Knight', 'w', 'b1', 'defiant', 'hostile', 'rumor'),
      piece('w-pawn', 'Pawn', 'w', 'a2', 'idle', 'loyal', 'sure'),
      piece('b-king', 'King', 'b', 'e8', 'idle', 'loyal', 'sure'),
    ]),
    {
      type: 'loyalty',
      pieceId: 'w-knight',
      band: 'hostile',
      cause: 'the order was insisted after a refusal',
    },
    {
      type: 'knowledge',
      pieceId: 'w-knight',
      band: 'rumor',
      cause: 'the order arrived as gossip, not as a look at the board',
    },
    {
      type: 'mood',
      pieceId: 'w-knight',
      mood: 'defiant',
      cause: 'the knight will not take the square',
    },
    {
      type: 'quip',
      pieceId: 'w-knight',
      quipId: 'mutiny_line',
    },
    {
      type: 'mutiny',
      pieceId: 'w-knight',
      phase: 'shiver',
      cause: 'the refusal is visible to the rank',
    },
    {
      type: 'mutiny',
      pieceId: 'w-knight',
      phase: 'back_turn',
      cause: 'the knight turns away from the order',
    },
    {
      type: 'mutiny',
      pieceId: 'w-knight',
      phase: 'refuse',
      cause: 'the square is refused',
    },
    {
      type: 'mutiny',
      pieceId: 'w-knight',
      phase: 'desert',
      cause: 'the knight leaves the board',
    },
    {
      type: 'knowledge',
      pieceId: 'w-pawn',
      band: 'rumor',
      cause: 'the pawn heard why the knight left, not where the pieces stand',
    },
    {
      type: 'quip',
      pieceId: 'w-pawn',
      quipId: 'loyalty_aside',
    },
    {
      type: 'debrief',
      title: 'After the mutiny',
      lines: [
        { pieceId: 'w-knight', quipId: 'debrief_line' },
        { pieceId: 'w-king', quipId: 'knowledge_aside' },
      ],
    },
  ];
}

export interface MockStudioOptions {
  readonly emit: 'timer' | 'sync';
}

export function createMockStudioFeed(options?: MockStudioOptions): StudioFeed {
  const listeners = new Set<(envelope: PresentationEnvelope) => void>();
  const timers: ReturnType<typeof setTimeout>[] = [];
  let disposed = false;
  let seq = 0;
  const emitMode = options?.emit ?? 'timer';

  const clearTimers = (): void => {
    for (const timer of timers) clearTimeout(timer);
    timers.length = 0;
  };

  const deliver = (event: PresentationEvent): void => {
    if (disposed) return;
    seq += 1;
    const envelope = { seq, event };
    for (const listener of [...listeners]) listener(envelope);
  };

  const play = (events: readonly PresentationEvent[]): void => {
    if (disposed) return;
    clearTimers();
    seq = 0;
    if (emitMode === 'sync') {
      for (const event of events) deliver(event);
      return;
    }
    events.forEach((event, index) => {
      const timer = setTimeout(() => deliver(event), index * STUDIO_BEAT_MS);
      timers.push(timer);
    });
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    playCapture() {
      play(captureScript());
    },
    playMutiny() {
      play(mutinyScript());
    },
    stop() {
      clearTimers();
    },
    dispose() {
      disposed = true;
      clearTimers();
      listeners.clear();
    },
  };
}

function snapshot(
  fen: string,
  pieces: readonly PresentationPiece[],
): PresentationEvent {
  return { type: 'snapshot', fen, pieces };
}

function piece(
  id: string,
  role: PresentationPiece['role'],
  side: PresentationPiece['side'],
  square: string,
  mood: PresentationPiece['mood'],
  loyalty: PresentationPiece['loyalty'],
  knowledge: PresentationPiece['knowledge'],
): PresentationPiece {
  return {
    id,
    role,
    side,
    square,
    mood,
    loyalty,
    knowledge,
    onBoard: true,
  };
}
