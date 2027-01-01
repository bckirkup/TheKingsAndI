import { Chess } from 'chess.js';

import { describe, expect, it } from 'vitest';

import {
  EMPTY_STUDIO,
  PIECE_MOODS,
  PIECE_ROLES,
  REQUIRED_QUIPS,
  ThemeManifestError,
  applyPresentation,
  isShivering,
  isTurnedAway,
  parsePresentationEnvelope,
  parseThemeManifest,
  resolveThemeAssetUrl,
  speechClearMs,
  speechStartDelay,
  visibleSpeech,
  type PieceMood,
  type PieceRoleName,
  type PresentationPiece,
  type ThemeManifest,
} from '../../src/ui/themeSlice/contract';
import {
  captureScript,
  createMockStudioFeed,
  mutinyScript,
} from '../../src/ui/themeSlice/feed';

const ROLE_GLYPH: Record<PieceRoleName, string> = {
  King: 'k',
  Queen: 'q',
  Rook: 'r',
  Bishop: 'b',
  Knight: 'n',
  Pawn: 'p',
};

describe('theme manifest parser', () => {
  it('accepts a manifest whose mood colors are distinct', () => {
    const manifest = parseThemeManifest(manifestFixture());
    expect(manifest.set_id).toBe('regimental_1776');
    expect(manifest.pieces).toHaveLength(PIECE_ROLES.length);
    for (const piece of manifest.pieces) {
      const colors = PIECE_MOODS.map((mood) => piece.moods[mood].color);
      expect(new Set(colors).size).toBe(PIECE_MOODS.length);
    }
  });

  it('rejects a repeated mood color and a missing required quip', () => {
    const duplicate = looseFixture();
    const king = duplicate.pieces[0];
    if (king === undefined) throw new Error('fixture missing king');
    const idle = king.moods['idle'];
    if (idle === undefined) throw new Error('fixture missing idle');
    king.moods['smug'] = {
      asset: idle.asset,
      badge: idle.badge,
      color: idle.color,
    };
    expect(() => parseThemeManifest(duplicate)).toThrow(ThemeManifestError);

    const missing = looseFixture();
    const queen = missing.pieces[1];
    if (queen === undefined) throw new Error('fixture missing queen');
    queen.quips = queen.quips.filter((quip) => quip.id !== 'mutiny_line');
    expect(() => parseThemeManifest(missing)).toThrow(/mutiny_line/);
  });

  it('rejects a quip that prints a score or a banned disposition', () => {
    const scored = looseFixture();
    const rook = scored.pieces[2];
    if (rook === undefined) throw new Error('fixture missing rook');
    const line = rook.quips.find((quip) => quip.id === 'debrief_line');
    if (line === undefined) throw new Error('fixture missing debrief');
    line.text = 'Your trust is -35 and the file is lost.';
    expect(() => parseThemeManifest(scored)).toThrow(/scores/);

    const banned = looseFixture();
    const bishop = banned.pieces[3];
    if (bishop === undefined) throw new Error('fixture missing bishop');
    const aside = bishop.quips.find((quip) => quip.id === 'loyalty_aside');
    if (aside === undefined) throw new Error('fixture missing aside');
    aside.text = 'We all know the tyrannical leader by now.';
    expect(() => parseThemeManifest(banned)).toThrow(/banned phrase/);
  });

  it('accepts an optional clip library and still loads packs without one', () => {
    const bare = parseThemeManifest(manifestFixture());
    expect(bare.clips).toBeUndefined();
    const withClips = parseThemeManifest({
      ...manifestFixture(),
      clips: {
        fps: 8,
        frame_count: 4,
        ids: [
          'enter',
          'walk',
          'refuse',
          'capture_victor',
          'capture_victim',
          'promote',
          'desert',
          'victory',
          'mourn',
        ],
      },
    });
    expect(withClips.clips?.ids).toHaveLength(9);
    expect(withClips.clips?.fps).toBe(8);
    const purist = parseThemeManifest({
      ...manifestFixture(),
      set_id: 'classic_purist',
      clips: {
        fps: 8,
        frame_count: 4,
        ids: [
          'enter',
          'place',
          'slide',
          'refuse',
          'tip',
          'promote',
          'desert',
          'victory',
          'mourn',
        ],
      },
    });
    expect(purist.clips?.ids).toContain('place');
    expect(purist.clips?.ids).toContain('slide');
    expect(purist.clips?.ids).toContain('tip');
    expect(() =>
      parseThemeManifest({
        ...manifestFixture(),
        set_id: 'classic_purist',
        clips: {
          fps: 8,
          frame_count: 4,
          ids: [
            'enter',
            'walk',
            'refuse',
            'capture_victor',
            'capture_victim',
            'promote',
            'desert',
            'victory',
            'mourn',
          ],
        },
      }),
    ).toThrow(/missing/);
  });
});

describe('presentation reducer', () => {
  it('keeps capture, speech, and mutiny inside the studio state', () => {
    let state = EMPTY_STUDIO;
    let sawLunge = false;
    for (const event of captureScript()) {
      const fingerprint = JSON.stringify(state);
      const next = applyPresentation(state, event);
      expect(JSON.stringify(state)).toBe(fingerprint);
      if (next.lunge !== null) {
        sawLunge = true;
        expect(next.lunge).toEqual({
          pieceId: 'w-knight',
          from: 'f3',
          to: 'e5',
        });
      }
      state = next;
    }
    expect(sawLunge).toBe(true);
    let replay = EMPTY_STUDIO;
    for (const event of captureScript()) {
      replay = applyPresentation(replay, event);
      const occupied = replay.pieces
        .filter((piece) => piece.onBoard)
        .map((piece) => piece.square);
      expect(new Set(occupied).size).toBe(occupied.length);
    }
    const opening = captureScript()[0];
    if (opening === undefined) throw new Error('capture script is empty');
    const quiet = applyPresentation(applyPresentation(EMPTY_STUDIO, opening), {
      type: 'move',
      ply: 1,
      san: 'Ng5',
      pieceId: 'w-knight',
      from: 'f3',
      to: 'g5',
      mood: 'idle',
    });
    expect(quiet.pieces.find((piece) => piece.id === 'w-knight')?.square).toBe(
      'g5',
    );
    const knight = state.pieces.find((piece) => piece.id === 'w-knight');
    const pawn = state.pieces.find((piece) => piece.id === 'b-pawn');
    expect(knight?.square).toBe('e5');
    expect(knight?.onBoard).toBe(true);
    expect(pawn?.onBoard).toBe(false);
    expect(state.shakeToken).toBe(1);
    expect(state.lunge).toBeNull();
    expect(state.speech.map((item) => item.quipId)).toEqual([
      'move_line',
      'captured_cry',
      'capture_blow',
      'debrief_line',
      'debrief_line',
    ]);

    let mutiny = EMPTY_STUDIO;
    const phases: string[] = [];
    for (const event of mutinyScript()) {
      mutiny = applyPresentation(mutiny, event);
      if (event.type === 'mutiny') phases.push(event.phase);
    }
    expect(phases).toEqual(['shiver', 'back_turn', 'refuse', 'desert']);
    const deserter = mutiny.pieces.find((piece) => piece.id === 'w-knight');
    expect(deserter?.onBoard).toBe(false);
    expect(deserter?.mood).toBe('mutinous');
    expect(mutiny.mutinyPhase['w-knight']).toBe('desert');
    expect(isShivering('shiver')).toBe(true);
    expect(isShivering('desert')).toBe(false);
    expect(isTurnedAway('back_turn')).toBe(true);
    expect(isTurnedAway('refuse')).toBe(true);
    expect(isTurnedAway('desert')).toBe(true);
    expect(isTurnedAway('shiver')).toBe(false);
  });

  it('ignores an event for an unknown piece and leaves state untouched', () => {
    const opening = captureScript()[0];
    if (opening === undefined) throw new Error('capture script is empty');
    const state = applyPresentation(EMPTY_STUDIO, opening);
    const next = applyPresentation(state, {
      type: 'mood',
      pieceId: 'missing',
      mood: 'panicked',
      cause: 'nobody is there',
    });
    expect(next).toBe(state);
  });

  it('grades the speech cap', () => {
    const opening = captureScript()[0];
    if (opening === undefined) throw new Error('capture script is empty');
    let state = applyPresentation(EMPTY_STUDIO, opening);
    for (const quipId of [
      'move_line',
      'capture_blow',
      'debrief_line',
    ] as const) {
      state = applyPresentation(state, {
        type: 'quip',
        pieceId: 'w-king',
        quipId,
      });
    }
    const caps = [1, 2, 3].map(
      (maxVisible) => visibleSpeech(state.speech, maxVisible).length,
    );
    expect(caps).toEqual([1, 2, 3]);
    expect(visibleSpeech(state.speech, 2).map((item) => item.quipId)).toEqual([
      'capture_blow',
      'debrief_line',
    ]);
    expect(visibleSpeech(state.speech, 0)).toEqual([]);
  });
});

describe('studio scripts', () => {
  it('matches the fen occupancy and plays a legal capture', () => {
    const capture = captureScript();
    const opening = capture[0];
    expect(opening?.type).toBe('snapshot');
    if (opening?.type !== 'snapshot') return;
    expect(occupancy(opening.fen)).toEqual(occupancyFromPieces(opening.pieces));
    const chess = new Chess(opening.fen);
    const move = chess.move('Nxe5');
    expect(move?.captured).toBe('p');
    expect(move?.from).toBe('f3');
    expect(move?.to).toBe('e5');

    const mutiny = mutinyScript();
    const muster = mutiny[0];
    if (muster?.type !== 'snapshot') throw new Error('mutiny has no snapshot');
    expect(occupancy(muster.fen)).toEqual(occupancyFromPieces(muster.pieces));
    expect(mutiny.some((event) => event.type === 'knowledge')).toBe(true);
    expect(mutiny.some((event) => event.type === 'loyalty')).toBe(true);
  });

  it('emits the capture script in order when the clock is sync', () => {
    const feed = createMockStudioFeed({ emit: 'sync' });
    const seen: string[] = [];
    feed.subscribe((envelope) => {
      seen.push(`${envelope.seq}:${envelope.event.type}`);
    });
    feed.playCapture();
    expect(seen).toEqual(
      captureScript().map((event, index) => `${index + 1}:${event.type}`),
    );
    feed.playMutiny();
    const mutinyTypes = mutinyScript().map((event) => event.type);
    expect(seen.slice(-mutinyTypes.length)).toEqual(
      mutinyTypes.map((type, index) => `${index + 1}:${type}`),
    );
    feed.dispose();
    feed.playCapture();
    expect(seen).toHaveLength(captureScript().length + mutinyScript().length);
  });
});

describe('speech gap', () => {
  it('grades the start delay and the clear time with the gap', () => {
    const gaps = [0, 240, 480];
    const delays = gaps.map((gapMs) => speechStartDelay(1, gapMs));
    const clears = gaps.map((gapMs) => speechClearMs(2200, gapMs, 2));
    expect(delays).toEqual([0, 240, 480]);
    expect(clears).toEqual([2200, 2440, 2680]);
    expect(speechStartDelay(0, 480)).toBe(0);
    expect(speechClearMs(2200, 480, 1)).toBe(2200);
  });
});

describe('presentation envelope', () => {
  it('drops a frame that smuggles a score field', () => {
    const accepted = parsePresentationEnvelope({
      seq: 1,
      event: { type: 'quip', pieceId: 'w-knight', quipId: 'move_line' },
    });
    expect(accepted?.event.type).toBe('quip');
    expect(
      parsePresentationEnvelope({
        seq: 2,
        event: {
          type: 'capture',
          ply: 1,
          attackerId: 'w-knight',
          victimId: 'b-pawn',
          from: 'f3',
          square: 'e5',
          trust: -35,
        },
      }),
    ).toBeNull();
    expect(
      parsePresentationEnvelope({ seq: 0, event: { type: 'quip' } }),
    ).toBeNull();
  });
});

describe('theme asset urls', () => {
  it('keeps pack paths absolute and resolves theme-relative files', () => {
    expect(
      resolveThemeAssetUrl(
        'classic_staunton',
        '/assets/packs/classic_staunton/white-king.png',
      ),
    ).toBe('/assets/packs/classic_staunton/white-king.png');
    expect(
      resolveThemeAssetUrl('classic_staunton', 'tokens/king/idle.svg'),
    ).toBe('/assets/themes/classic_staunton/tokens/king/idle.svg');
    expect(
      resolveThemeAssetUrl(
        'classic_staunton',
        '/assets/packs/classic_staunton/{side}-king.png',
        'b',
      ),
    ).toBe('/assets/packs/classic_staunton/black-king.png');
  });
});

interface LoosePiece {
  moods: Record<string, { asset: string; badge: string; color: string }>;
  quips: { id: string; trigger: string; text: string }[];
}

function looseFixture(): { pieces: LoosePiece[] } {
  return JSON.parse(JSON.stringify(manifestFixture())) as {
    pieces: LoosePiece[];
  };
}

function occupancy(fen: string): string[] {
  const chess = new Chess(fen);
  const cells: string[] = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell === null) continue;
      cells.push(`${cell.color}${cell.type}${cell.square}`);
    }
  }
  return cells.sort();
}

function occupancyFromPieces(pieces: readonly PresentationPiece[]): string[] {
  return pieces
    .filter((piece) => piece.onBoard)
    .map((piece) => `${piece.side}${ROLE_GLYPH[piece.role]}${piece.square}`)
    .sort();
}

function manifestFixture(): ThemeManifest {
  return {
    set_id: 'regimental_1776',
    tile: { width: 256, height: 320 },
    display_name: 'Regimental 1776',
    tagline: 'Hessians and Continentals, still arguing.',
    voice:
      'Satirical camp talk. Every line names an order, a capture, or a leaving.',
    stage: {
      background: '#1a140c',
      boardLight: '#d7c4a3',
      boardDark: '#8c5a3c',
      ink: '#f4e7d0',
      bubble: '#f4e7d0',
      bubbleInk: '#1a140c',
    },
    pieces: PIECE_ROLES.map((role, index) => pieceTheme(role, index)),
    animation_presets: {
      idle_sway: preset(2, 2800, 0, 0),
      lunge: preset(0, 180, 18, 0),
      hitstop: preset(0, 80, 0, 0),
      screen_shake: preset(6, 280, 0, 0),
      particle_burst: preset(16, 360, 0, 0),
      mutiny_shiver: preset(3, 420, 0, 0),
      back_turn: preset(0, 360, 0, 180),
    },
    speech: { maxVisible: 3, holdMs: 2200, gapMs: 120 },
  };
}

function pieceTheme(role: PieceRoleName, index: number) {
  const moods = Object.fromEntries(
    PIECE_MOODS.map((mood, moodIndex) => [
      mood,
      moodVisual(mood, index, moodIndex),
    ]),
  ) as ThemeManifest['pieces'][number]['moods'];
  return {
    role,
    name: `${role} Brass`,
    tagline: `${role} keeps a private opinion of the order.`,
    anchor: { x: index - 2, y: -8 },
    moods,
    quips: REQUIRED_QUIPS.map((quip) => ({
      id: quip.id,
      trigger: quip.trigger,
      text: `${role} speaks to ${quip.id.replaceAll('_', ' ')} without a score.`,
    })),
  };
}

function moodVisual(mood: PieceMood, roleIndex: number, moodIndex: number) {
  const channel = (32 + roleIndex * 8 + moodIndex * 20)
    .toString(16)
    .padStart(2, '0');
  return {
    asset: `tokens/${mood}.svg`,
    badge: mood.slice(0, 8),
    color: `#${channel}${channel}${channel}`,
  };
}

function preset(
  amplitudePx: number,
  periodMs: number,
  travelPx: number,
  rotateDeg: number,
) {
  return { amplitudePx, periodMs, travelPx, rotateDeg };
}
