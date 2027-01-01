import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  arenaDecision,
  arenaNotice,
  cueWinsOverQuips,
} from '../src/app/arenaMatch';
import {
  presentationFromMatch,
  seedFromBoard,
  studioFromMatch,
} from '../src/app/liveMatchStudio';
import { pickerWorldIds, loadCareerPack } from '../src/app/worldPreference';
import { LivingBoard } from '../src/chess';
import { createFakeEnginePort } from '../src/engine/fake';
import {
  DIALOGUE_LINES,
  lineFor,
  narratorIntro,
  situationKeyFor,
} from '../src/narrative';
import { shippedPackWorldIds } from '../src/narrative/packLoader';
import { MatchSession } from '../src/orchestration/matchSession';
import { createStartingRoster } from '../src/orchestration/roster';
import { WORLD_PREFERENCE_KEY } from '../src/app/worldPreference';
import type { MatchEvent } from '../src/psychology';

function stubStorage(
  initial: Record<string, string> = {},
): Map<string, string> {
  const store = new Map<string, string>(Object.entries(initial));
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    },
  });
  return store;
}

describe('career shell world latch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('offers only worlds whose packs load', () => {
    stubStorage();
    expect(pickerWorldIds()).toEqual(shippedPackWorldIds());
    expect(pickerWorldIds()).toContain('military');
    expect(pickerWorldIds()).toContain('medieval');
    expect(pickerWorldIds()).toContain('corporate');
    expect(pickerWorldIds()).toContain('classic_purist');
    expect(pickerWorldIds()).toContain('regimental_1776');
    expect(pickerWorldIds()).toContain('classic_staunton');
  });

  it('loads the saved world pack', () => {
    stubStorage({ [WORLD_PREFERENCE_KEY]: 'military' });
    expect(loadCareerPack().worldId).toBe('military');
    stubStorage({ [WORLD_PREFERENCE_KEY]: 'medieval' });
    expect(loadCareerPack().worldId).toBe('medieval');
  });

  it('speaks the active pack for an existing cue kind', () => {
    const request = {
      cue: {
        eventKind: 'refusal' as const,
        pieceId: 'w:N:b1',
        san: 'Nf3',
        verdict: 'MORAL_REFUSAL' as const,
      },
      pieceRole: 'Knight' as const,
      trust: -20,
      ply: 4,
      seed: 99,
    };
    expect(lineFor(request, 'military')).toBe(lineFor(request));
    expect(
      narratorIntro({ act: 1, mandate: 90, worldId: 'military' }),
    ).toContain('first command');
  });

  it('uses pack notices on arena refusal and succession prompts', () => {
    const act = {
      override: () => undefined,
      replan: () => undefined,
      acknowledge: () => undefined,
      step: () => undefined,
      fastForward: () => undefined,
    };
    const refusal = arenaDecision(
      {
        phase: 'playing',
        pending: {
          verdict: 'MORAL_REFUSAL',
          actor: {
            id: 'w:P:e2',
            role: 'Pawn',
            E_i: 20,
            engagementFactor: 1,
          },
          san: 'e4',
          intent: { from: 'e2', to: 'e4' },
          outcome: { refusalThreshold: 1, perceivedValue: 0 },
          moveEval: { vLeaderImplied: 0, deltaV_board: 0 },
        },
        dialogueCue: null,
        ply: 2,
        winScore: 50,
        dismissed: false,
      } as never,
      (_id, role) => role,
      'No.',
      act,
      'military',
    );
    expect(refusal?.kicker).toBe('Why orders are refused');
    expect(JSON.stringify(refusal?.facts)).not.toMatch(/\d/);

    const succession = arenaDecision(
      {
        phase: 'succession_spectate',
        pending: null,
        dialogueCue: null,
        ply: 8,
        winScore: 50,
        dismissed: true,
      },
      (_id, role) => role,
      null,
      act,
      'military',
    );
    expect(succession?.body).toContain('Colonel commands the remainder');

    const opening = arenaNotice(
      {
        phase: 'playing',
        pending: null,
        dialogueCue: null,
        ply: 1,
        winScore: 50,
        dismissed: false,
      },
      [],
      (_id, role) => role,
      null,
      false,
      'military',
      'This is your first command.',
    );
    expect(opening?.body).toBe('This is your first command.');
  });

  it('maps the new match cues onto the active pack situation keys', () => {
    const base = {
      pieceRole: 'Knight' as const,
      trust: 10,
      ply: 6,
      seed: 11,
    };
    expect(
      situationKeyFor({
        ...base,
        cue: {
          eventKind: 'capture',
          pieceId: 'w:N:b1',
          san: 'Nxe5',
          captureBeat: 'taken',
        },
      }),
    ).toBe('capture.taken');
    expect(
      situationKeyFor({
        ...base,
        cue: {
          eventKind: 'capture',
          pieceId: 'w:N:b1',
          san: 'Nxe5',
          captureBeat: 'struck',
        },
      }),
    ).toBe('capture.struck');
    expect(
      situationKeyFor({
        ...base,
        cue: { eventKind: 'promotion', pieceId: 'w:P:e7', san: 'e8=Q' },
      }),
    ).toBe('promotion.attained');
    expect(
      situationKeyFor({
        ...base,
        cue: { eventKind: 'victory', pieceId: 'w:K:e1', san: 'Qxf7#' },
      }),
    ).toBe('victory.close');
    expect(
      situationKeyFor({
        ...base,
        cue: { eventKind: 'defeat', pieceId: 'w:K:e1', san: 'Qxf2#' },
      }),
    ).toBe('defeat.close');
    expect(
      situationKeyFor({
        ...base,
        cue: { eventKind: 'mourning', pieceId: 'w:K:e1', san: 'Nxe5' },
      }),
    ).toBe('mourning.fallen');
    const struck = lineFor(
      {
        ...base,
        cue: {
          eventKind: 'capture',
          pieceId: 'w:N:b1',
          san: 'Nxe5',
          captureBeat: 'struck',
        },
      },
      'military',
    );
    expect(struck.length).toBeGreaterThan(0);
    expect(struck).toBe(
      lineFor({
        ...base,
        cue: {
          eventKind: 'capture',
          pieceId: 'w:N:b1',
          san: 'Nxe5',
          captureBeat: 'struck',
        },
      }),
    );
    const bishopBank = DIALOGUE_LINES['capture.struck']
      .slice(14, 21)
      .map((template) => template.replaceAll('{san}', 'Bxg5'));
    const bishopLine = lineFor({
      cue: {
        eventKind: 'capture',
        pieceId: 'w:B:c1',
        san: 'Bxg5',
        captureBeat: 'struck',
      },
      pieceRole: 'Bishop',
      trust: 10,
      ply: 6,
      seed: 11,
    });
    expect(bishopBank).toContain(bishopLine);
    expect(bishopLine).not.toMatch(/Tanker|Rifleman|Colonel/);
  });

  it('lets a capture pack line win over the capture theme quip', () => {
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
        verdict: 'COMPLIANT_EXECUTION',
      },
      {
        t: 'CAPTURE',
        ply: 1,
        victim: pawn.id,
        by: knight.id,
      },
    ];
    const withQuips = studioFromMatch({
      seed,
      events,
      board,
      observation: [],
      playerSide: 'w',
    });
    expect(withQuips.speech.map((item) => item.quipId)).toContain(
      'capture_blow',
    );
    const cue = {
      eventKind: 'capture' as const,
      pieceId: knight.id,
      san: 'Nxe5',
      captureBeat: 'struck' as const,
    };
    expect(cueWinsOverQuips(cue)).toBe(true);
    const spoken = presentationFromMatch(events, seed, 'w', cue);
    expect(spoken.some((event) => event.type === 'quip')).toBe(false);
    const quiet = studioFromMatch({
      seed,
      events,
      board,
      observation: [],
      playerSide: 'w',
      dialogueCue: cue,
    });
    expect(quiet.speech).toEqual([]);
    const king = board.pieceAt('e8');
    if (king === undefined) throw new Error('missing black king');
    board.applySan('Kf8');
    const afterReply: MatchEvent[] = [
      ...events,
      {
        t: 'MOVE',
        ply: 2,
        san: 'Kf8',
        pieceId: king.id,
        verdict: 'COMPLIANT_EXECUTION',
      },
    ];
    const afterOpponent = presentationFromMatch(afterReply, seed, 'w', cue);
    expect(afterOpponent.some((event) => event.type === 'quip')).toBe(false);
  });

  it('emits a capture cue when the player takes a piece', async () => {
    const board = LivingBoard.fromFen('4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1');
    const session = new MatchSession({
      seed: 5,
      engine: createFakeEnginePort(),
      initialBoard: board,
      initialTrust: 90,
      opponentArchetype: 'random',
    });
    const knight = board.pieceAt('f3');
    if (knight === undefined) throw new Error('missing f3 knight');
    const accepted = await session.submitPlayerIntent({
      from: 'f3',
      to: 'e5',
    });
    if (session.snapshot().phase === 'awaiting_player') {
      await session.confirmOverride();
    }
    expect(accepted).toBe(true);
    const cue = session.snapshot().dialogueCue;
    expect(cue).not.toBeNull();
    expect(
      cue?.eventKind === 'capture' ||
        cue?.eventKind === 'heroic' ||
        cue?.eventKind === 'quiet_quit' ||
        cue?.eventKind === 'victory' ||
        cue?.eventKind === 'defeat' ||
        cue?.eventKind === 'mourning',
    ).toBe(true);
    if (cue?.eventKind === 'capture') {
      expect(cue.captureBeat === 'struck' || cue.captureBeat === 'taken').toBe(
        true,
      );
    }
  });

  it('does not emit mourning when a piece deserts', async () => {
    const board = LivingBoard.fromFen('4k3/8/8/8/8/3q4/4P3/4K3 w - - 0 1');
    const roster = createStartingRoster(board, 'w', -100, 0.5).map((piece) =>
      piece.role === 'King'
        ? piece
        : { ...piece, T_i: -100, M_i: 0, B_i: 100, engagementFactor: 0.1 },
    );
    const session = new MatchSession({
      seed: 3,
      engine: createFakeEnginePort(),
      initialBoard: board,
      initialRoster: roster,
      opponentArchetype: 'random',
    });
    await session.submitPlayerIntent({ from: 'e2', to: 'e4' });
    expect(session.snapshot().pending?.verdict).toBe('DESERTION_MUTINY');
    await session.acknowledgeDesertion();
    expect(
      session.snapshot().events.some((event) => event.t === 'DESERTION'),
    ).toBe(true);
    expect(session.snapshot().dialogueCue?.eventKind).not.toBe('mourning');
    expect(
      session.snapshot().events.some((event) => event.t === 'GRIEF_MOURNING'),
    ).toBe(false);
  });

  it('emits mourning when a piece falls or grief projects', async () => {
    const fallBoard = LivingBoard.fromFen('4k3/8/8/8/8/3q4/4P3/4K3 w - - 0 1');
    const fall = new MatchSession({
      seed: 5,
      engine: createFakeEnginePort(),
      initialBoard: fallBoard,
      initialTrust: 90,
      opponentArchetype: 'tyrannical',
    });
    await fall.submitPlayerIntent({ from: 'e2', to: 'e4' });
    if (fall.snapshot().phase === 'awaiting_player') {
      await fall.confirmOverride();
    }
    const fallen = fall
      .snapshot()
      .events.some(
        (event) => event.t === 'CAPTURE' && event.victim.startsWith('w:'),
      );
    expect(fallen).toBe(true);
    expect(fall.snapshot().dialogueCue?.eventKind).toBe('mourning');
    expect(
      fall.snapshot().events.some((event) => event.t === 'GRIEF_MOURNING'),
    ).toBe(true);

    const griefBoard = LivingBoard.standard();
    const king = griefBoard.pieceAt('e1');
    if (king === undefined) throw new Error('missing white king');
    const grief = new MatchSession({
      seed: 5,
      engine: createFakeEnginePort(),
      initialBoard: griefBoard,
      initialTrust: 90,
      opponentArchetype: 'random',
      rosterPreamble: [
        {
          t: 'GRIEF_MOURNING',
          ply: 1,
          pieceId: king.id,
          mournedId: 'w:P:e2',
          cause: 'captured',
          weekOrMatch: 0,
        },
      ],
    });
    await grief.submitPlayerIntent({ from: 'a2', to: 'a3' });
    if (grief.snapshot().phase === 'awaiting_player') {
      await grief.confirmOverride();
    }
    expect(grief.snapshot().dialogueCue?.eventKind).toBe('mourning');
  });
});
