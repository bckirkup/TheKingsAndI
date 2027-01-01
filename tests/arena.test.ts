import { readFileSync } from 'node:fs';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  arenaDecision,
  arenaNotice,
  arenaOrders,
  checkedKing,
  orderAt,
  loadMatchView,
  saveMatchView,
  type ArenaActions,
} from '../src/app/arenaMatch';
import { LiveArena } from '../src/app/LiveArena';
import {
  presentationFromMatch,
  seedFromBoard,
  studioFromMatch,
} from '../src/app/liveMatchStudio';
import { LivingBoard } from '../src/chess';
import { createFakeEnginePort } from '../src/engine/fake';
import { MatchSession } from '../src/orchestration/matchSession';
import {
  projectOwnRosterObservation,
  type ObservationPiece,
} from '../src/orchestration/observation';
import { createStartingRoster } from '../src/orchestration/roster';
import { CameraPad, LayoutDrawer } from '../src/ui/arena/ArenaControls';
import {
  ALL_SQUARES,
  approachCamera,
  CAMERA_LIMITS,
  cameraForKey,
  clampCamera,
  createProjection,
  DEFAULT_CAMERA,
  depthOf,
  isLight,
  leanCamera,
  nudgeCamera,
  pickSquare,
  project,
  squareAt,
  squareCenter,
  unproject,
} from '../src/ui/arena/camera';
import {
  environmentFor,
  makeMotes,
  placeProps,
  rgba,
  shade,
} from '../src/ui/arena/environment';
import {
  activePrompt,
  armyStatus,
  bandLevel,
  foldArenaFeed,
  makeNameLookup,
  mergeChat,
  parseComposer,
  plyStamp,
  showMarker,
  spokenAnchor,
  sortRoster,
  visibleChat,
  type ArenaPrompt,
  type ChatLine,
} from '../src/ui/arena/model';
import { PromptCard } from '../src/ui/arena/PromptCard';
import { paintAtmosphere, paintScenery } from '../src/ui/arena/scenery';
import {
  addChatWindow,
  applyLayoutPreset,
  DEFAULT_SETTINGS,
  dockWidth,
  dropFrame,
  loadSettings,
  MAX_CHAT_WINDOWS,
  OPACITY_MIN,
  parseSettings,
  removeChatWindow,
  saveSettings,
  toggleMember,
  updateFrame,
} from '../src/ui/arena/settings';
import { StatusWindow } from '../src/ui/arena/StatusWindow';
import {
  clipFrameFile,
  parseThemeManifest,
  THEME_SET_IDS,
  type PresentationEvent,
  type PresentationPiece,
} from '../src/ui/themeSlice/contract';
import { selectBeatClips } from '../src/ui/arena/clips';
import { captureScript, mutinyScript } from '../src/ui/themeSlice/feed';

const manifest = parseThemeManifest(
  JSON.parse(
    readFileSync('public/assets/themes/regimental_1776/manifest.json', 'utf8'),
  ),
);
const VIEW = { width: 1600, height: 900, insetLeft: 200, insetRight: 200 };
const noop = (): void => undefined;

function piece(
  id: string,
  side: 'w' | 'b',
  square: string,
  role: PresentationPiece['role'] = 'Pawn',
): PresentationPiece {
  return {
    id,
    role,
    side,
    square,
    mood: 'idle',
    loyalty: 'wary',
    knowledge: 'sure',
    onBoard: true,
  };
}

function seen(
  id: string,
  trust: ObservationPiece['trust'],
  morale: ObservationPiece['morale'] = 'steady',
): ObservationPiece {
  return {
    id,
    role: 'Pawn',
    trust,
    morale,
    trauma: 'clear',
    affinities: [{ peerId: 'b', heat: 'warm' }],
    classHeat: [{ role: 'King', heat: 'cold' }],
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubStorage(): void {
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
  });
}

describe('arena camera', () => {
  it('clamps every axis to its limit', () => {
    const far = nudgeCamera(DEFAULT_CAMERA, {
      yaw: 500,
      pitch: -500,
      zoom: 50,
      panX: 9,
      panY: -9,
    });
    expect(far).toEqual({
      yaw: CAMERA_LIMITS.yaw.max,
      pitch: CAMERA_LIMITS.pitch.min,
      zoom: CAMERA_LIMITS.zoom.max,
      panX: CAMERA_LIMITS.panX.max,
      panY: CAMERA_LIMITS.panY.min,
    });
    expect(clampCamera({ ...DEFAULT_CAMERA, yaw: Number.NaN }).yaw).toBe(
      DEFAULT_CAMERA.yaw,
    );
  });

  it('keeps the player side nearest at every allowed angle', () => {
    for (const yaw of [CAMERA_LIMITS.yaw.min, CAMERA_LIMITS.yaw.max]) {
      const p = createProjection({ ...DEFAULT_CAMERA, yaw }, VIEW);
      const near = squareCenter('e1', 'w');
      const far = squareCenter('e8', 'w');
      expect(depthOf(p, near.x, near.z)).toBeGreaterThan(
        depthOf(p, far.x, far.z),
      );
      expect(squareCenter('e8', 'b').z).toBeGreaterThan(0);
    }
  });

  it('round-trips every square through the projection', () => {
    const p = createProjection(DEFAULT_CAMERA, VIEW);
    for (const side of ['w', 'b'] as const) {
      for (const sq of ALL_SQUARES) {
        const c = squareCenter(sq, side);
        const s = project(p, c.x, 0, c.z);
        const g = unproject(p, s.x, s.y);
        expect(squareAt(g.x, g.z, side)).toBe(sq);
      }
    }
    expect(squareAt(6, 0, 'w')).toBeNull();
    expect(isLight('a1')).toBe(false);
    expect(isLight('h1')).toBe(true);
  });

  it('scales with zoom and eases to its target', () => {
    const wide = createProjection(DEFAULT_CAMERA, VIEW).scale;
    const close = createProjection({ ...DEFAULT_CAMERA, zoom: 1.5 }, VIEW);
    expect(close.scale).toBeCloseTo(wide * 1.5);
    const target = { ...DEFAULT_CAMERA, yaw: 40 };
    expect(approachCamera(DEFAULT_CAMERA, target, 0.5).yaw).toBe(35);
    expect(approachCamera(target, target, 0.5)).toBe(target);
  });

  it('maps keys and leans within limits', () => {
    expect(cameraForKey(DEFAULT_CAMERA, 'Q')?.yaw).toBeGreaterThan(30);
    expect(cameraForKey({ ...DEFAULT_CAMERA, yaw: 10 }, 'r')).toBe(
      DEFAULT_CAMERA,
    );
    expect(cameraForKey(DEFAULT_CAMERA, 'x')).toBeNull();
    expect(cameraForKey(DEFAULT_CAMERA, 'toString')).toBeNull();
    const leaned = leanCamera(DEFAULT_CAMERA, 'h1', 'w');
    expect(leaned.zoom).toBeGreaterThan(1);
    expect(leaned.panX).toBeLessThan(0);
  });

  it('prefers a lit square over a piece body in front of it', () => {
    const p = createProjection(DEFAULT_CAMERA, VIEW);
    const c = squareCenter('e4', 'w');
    const s = project(p, c.x, 0, c.z);
    const body = { square: 'e3', x: s.x, y: s.y + 20, depth: 1, height: 80 };
    expect(pickSquare(p, 'w', s, [body], new Set(['e4']))).toBe('e4');
    expect(pickSquare(p, 'w', s, [body], new Set())).toBe('e3');
    expect(pickSquare(p, 'w', s, [], new Set())).toBe('e4');
  });
});

describe('arena settings', () => {
  it('round-trips and repairs stored preferences', () => {
    const split = applyLayoutPreset(DEFAULT_SETTINGS, 'split');
    expect(parseSettings(JSON.stringify(split))).toEqual(split);
    expect(parseSettings('{oops')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    const fixed = parseSettings(
      JSON.stringify({
        opacity: 0,
        markers: 'loud',
        chats: [{ title: ' ', channels: ['battle', 'nope'] }],
        camera: { yaw: 999 },
      }),
    );
    expect(fixed.opacity).toBe(OPACITY_MIN);
    expect(fixed.markers).toBe('all');
    expect(fixed.chats[0]?.title).toBe('Comms');
    expect(fixed.chats[0]?.channels).toEqual(['battle']);
    expect(fixed.camera.yaw).toBe(CAMERA_LIMITS.yaw.max);
    expect(parseSettings('{"chats":[]}').chats).toHaveLength(1);
  });

  it('persists layout and view choice, and survives missing storage', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(loadMatchView()).toBe('arena');
    saveSettings(DEFAULT_SETTINGS);
    saveMatchView('classic');
    stubStorage();
    const clear = applyLayoutPreset(DEFAULT_SETTINGS, 'clear');
    saveSettings(clear);
    expect(loadSettings()).toEqual(clear);
    saveMatchView('classic');
    expect(loadMatchView()).toBe('classic');
    expect(applyLayoutPreset(clear, 'standard')).toEqual(DEFAULT_SETTINGS);
  });

  it('bounds the number of chat windows', () => {
    let s = DEFAULT_SETTINGS;
    for (let i = 0; i < 5; i += 1) s = addChatWindow(s);
    expect(s.chats).toHaveLength(MAX_CHAT_WINDOWS);
    expect(new Set(s.chats.map((c) => c.id)).size).toBe(MAX_CHAT_WINDOWS);
    for (const c of s.chats) s = removeChatWindow(s, c.id);
    expect(s.chats).toHaveLength(1);
    expect(toggleMember(['a'], 'b', ['a', 'b'])).toEqual(['a', 'b']);
    expect(toggleMember(['a', 'b'], 'a', ['a', 'b'])).toEqual(['b']);
  });

  it('docks windows dropped at an edge and measures docks', () => {
    expect(dropFrame(5, 100, 300, VIEW).dock).toBe('left');
    expect(dropFrame(1290, 100, 300, VIEW).dock).toBe('right');
    expect(dropFrame(800, 450, 300, VIEW)).toEqual({
      dock: 'float',
      x: 0.5,
      y: 0.5,
    });
    expect(dropFrame(800, 880, 300, VIEW).y).toBeCloseTo(
      (VIEW.height - 220) / VIEW.height,
    );
    expect(dockWidth(DEFAULT_SETTINGS, 'left')).toBe(300);
    const hidden = updateFrame(DEFAULT_SETTINGS, 'status', { visible: false });
    expect(dockWidth(hidden, 'left')).toBe(0);
    const big = updateFrame(DEFAULT_SETTINGS, 'chat-1', { size: 'large' });
    expect(dockWidth(big, 'right')).toBeGreaterThan(300);
  });
});

describe('arena feed and status', () => {
  const pieces = [
    piece('a', 'w', 'e2'),
    piece('b', 'w', 'd2'),
    piece('x', 'b', 'd5'),
  ];
  const nameOf = makeNameLookup(new Map([['a', 'Ada']]), manifest, 'w');
  const fold = (events: PresentationEvent[]) =>
    foldArenaFeed({ events, pieces, playerSide: 'w', nameOf, manifest });

  it('routes events to channels and records who left', () => {
    const feed = fold([
      {
        type: 'move',
        ply: 3,
        san: 'exd3',
        pieceId: 'a',
        from: 'e2',
        to: 'd3',
        mood: 'idle',
      },
      { type: 'quip', pieceId: 'a', quipId: 'move_line' },
      {
        type: 'capture',
        ply: 3,
        attackerId: 'a',
        victimId: 'x',
        from: 'e2',
        square: 'd3',
      },
      { type: 'quip', pieceId: 'a', quipId: 'capture_blow' },
      {
        type: 'mood',
        pieceId: 'b',
        mood: 'defiant',
        cause: 'the piece refused',
      },
      { type: 'knowledge', pieceId: 'b', band: 'rumor', cause: 'heard talk' },
      { type: 'loyalty', pieceId: 'b', band: 'loyal', cause: 'saw courage' },
      { type: 'mutiny', pieceId: 'b', phase: 'refuse', cause: 'will not go' },
      { type: 'mutiny', pieceId: 'b', phase: 'desert', cause: 'walks away' },
      { type: 'quip', pieceId: 'b', quipId: 'mutiny_line' },
      { type: 'debrief', title: 'After', lines: [] },
    ]);
    expect(visibleChat(feed.lines, ['battle'])).toHaveLength(3);
    expect(visibleChat(feed.lines, ['ranks'])).toHaveLength(3);
    expect(visibleChat(feed.lines, ['counsel'])[0]?.text).toBe(
      'The piece refused.',
    );
    expect(feed.lines[0]?.speaker).toBe('Ada');
    expect(feed.fallen.map((f) => f.how)).toEqual(['captured', 'deserted']);
    expect(feed.beats.map((b) => b.kind)).toEqual([
      'move',
      'capture',
      'refuse',
      'desert',
    ]);
    expect(plyStamp(3)).toBe('M2');
    expect(plyStamp(0)).toBe('—');
  });

  it('folds a reaction shared by several pieces into one line', () => {
    const heard = (pieceId: string): PresentationEvent => ({
      type: 'knowledge',
      pieceId,
      band: 'sure',
      cause: 'the call was borne out',
    });
    const feed = fold([
      heard('a'),
      heard('b'),
      {
        type: 'move',
        ply: 1,
        san: 'e4',
        pieceId: 'a',
        from: 'e2',
        to: 'e4',
        mood: 'idle',
      },
      heard('a'),
    ]);
    expect(visibleChat(feed.lines, ['counsel']).map((l) => l.speaker)).toEqual([
      'Ada +1',
      'Ada',
    ]);
  });

  it('anchors spoken lines beside the speaker’s own move', () => {
    const events: PresentationEvent[] = [
      {
        type: 'move',
        ply: 1,
        san: 'e4',
        pieceId: 'a',
        from: 'e2',
        to: 'e4',
        mood: 'idle',
      },
      {
        type: 'move',
        ply: 2,
        san: 'd5',
        pieceId: 'x',
        from: 'd7',
        to: 'd5',
        mood: 'idle',
      },
    ];
    expect(spokenAnchor(events, 'a', 'e4')).toEqual({ after: 1, ply: 1 });
    expect(spokenAnchor(events, 'a', null)).toEqual({ after: 2, ply: null });
    const folded = fold(events).lines;
    const [first] = folded;
    if (first === undefined) throw new Error('expected a move line');
    const said = { ...first, id: 'said', after: 1 };
    expect(mergeChat(folded, [said]).map((l) => l.id)).toEqual([
      'e0',
      'said',
      'e1',
    ]);
  });

  it('never voices private enemy state', () => {
    const feed = fold([
      { type: 'mood', pieceId: 'x', mood: 'panicked', cause: 'secret fear' },
      { type: 'knowledge', pieceId: 'x', band: 'rumor', cause: 'secret' },
      { type: 'loyalty', pieceId: 'x', band: 'hostile', cause: 'secret' },
      { type: 'mutiny', pieceId: 'x', phase: 'shiver', cause: 'secret' },
      { type: 'quip', pieceId: 'x', quipId: 'move_line' },
    ]);
    expect(feed.lines).toEqual([]);
    for (const script of [captureScript(), mutinyScript()]) {
      const first = script[0];
      if (first?.type !== 'snapshot') throw new Error('no snapshot');
      const out = foldArenaFeed({
        events: script,
        pieces: first.pieces,
        playerSide: 'w',
        nameOf,
        manifest,
      });
      expect(
        out.lines.some(
          (l) => l.pieceId?.startsWith('b-') && l.channel !== 'battle',
        ),
      ).toBe(false);
    }
  });

  it('interleaves local notes and parses typed orders', () => {
    const line = (id: string, after: number): ChatLine => ({
      id,
      after,
      channel: 'notes',
      speaker: 'You',
      text: id,
      ply: 1,
      tone: 'neutral',
      pieceId: null,
    });
    expect(
      mergeChat(
        [line('f1', 1), line('f5', 5)],
        [line('n0', 0), line('n3', 3), line('n9', 9)],
      ).map((l) => l.id),
    ).toEqual(['n0', 'f1', 'n3', 'f5', 'n9']);
    const orders = [{ from: 'e2', to: 'e4', san: 'e4' }];
    expect(parseComposer('  ', orders).kind).toBe('empty');
    expect(parseComposer('hold the centre', orders).kind).toBe('note');
    expect(parseComposer('E2-E4', orders)).toEqual({
      kind: 'order',
      order: orders[0],
    });
    expect(parseComposer('/order e4', orders).kind).toBe('order');
    expect(parseComposer('e2e5', orders).kind).toBe('rejected');
    expect(parseComposer('e2e4', []).kind).toBe('rejected');
  });

  it('summarises the army and filters overhead markers', () => {
    const temper = (...t: ObservationPiece['trust'][]) =>
      armyStatus(
        t.map((w, i) => seen(String(i), w)),
        pieces,
        'w',
      ).temper;
    const all = [
      temper(),
      temper('hostile'),
      temper('hostile', 'wary', 'wary'),
      temper('loyal'),
      temper('wary'),
    ];
    expect(new Set(all).size).toBe(5);
    const status = armyStatus([seen('a', 'loyal')], pieces, 'w');
    expect([status.standing, status.enemyStanding]).toEqual([2, 1]);
    expect(
      sortRoster([piece('p', 'w', 'a2'), piece('k', 'w', 'e1', 'King')], 'w')[0]
        ?.id,
    ).toBe('k');
    expect(bandLevel('wounded').level).toBeLessThan(bandLevel('clear').level);
    expect(showMarker('all', undefined, 'idle', true)).toBe(false);
    expect(showMarker('off', seen('a', 'hostile'), 'idle', true)).toBe(false);
    expect(showMarker('alerts', seen('a', 'loyal'), 'idle', false)).toBe(false);
    expect(showMarker('alerts', seen('a', 'hostile'), 'idle', false)).toBe(
      true,
    );
  });

  it('lets decisions through even when notices are off', () => {
    const prompt: ArenaPrompt = {
      id: 'p',
      tone: 'warn',
      kicker: 'K',
      title: 'T',
      body: 'B',
      quote: 'Spoken',
      pieceId: null,
      facts: [{ label: 'L', value: 'Fact' }],
      actions: [{ id: 'a', label: 'Go', kind: 'primary', run: noop }],
      optional: true,
    };
    expect(activePrompt(prompt, null, false, 'p')).toBe(prompt);
    expect(activePrompt(null, prompt, false, null)).toBeNull();
    expect(activePrompt(null, prompt, true, 'p')).toBeNull();
    expect(activePrompt(null, prompt, true, null)).toBe(prompt);
    const render = (detail: 'full' | 'brief') =>
      renderToStaticMarkup(
        createElement(PromptCard, {
          prompt,
          prefs: { ...DEFAULT_SETTINGS.prompts, detail },
          portrait: null,
          busy: false,
          onDismiss: noop,
        }),
      );
    expect(render('full')).toContain('Fact');
    expect(render('brief')).not.toContain('Fact');
    expect(render('brief')).toContain('Go');
  });
});

describe('arena rendering', () => {
  it('paints every environment deterministically', () => {
    const calls: string[] = [];
    const gradient = { addColorStop: noop };
    const ctx = new Proxy(
      {},
      {
        get: (_t, key: string) => () => {
          calls.push(key);
          return gradient;
        },
        set: () => true,
      },
    ) as CanvasRenderingContext2D;
    const p = createProjection(DEFAULT_CAMERA, VIEW);
    for (const id of THEME_SET_IDS) {
      const env = environmentFor(id);
      const props = placeProps(env);
      expect(props).toEqual(placeProps(env));
      expect(
        props.every((q) => Math.max(Math.abs(q.x), Math.abs(q.z)) > 5),
      ).toBe(true);
      calls.length = 0;
      paintScenery(ctx, p, env, VIEW, 'w', true);
      paintAtmosphere(ctx, p, env, VIEW, makeMotes(5, 1), props, 1.5);
      expect(calls.filter((c) => c === 'fillText')).toHaveLength(16);
    }
    expect(rgba('#ff0000', 0.5)).toBe('rgba(255,0,0,0.5)');
    expect(shade('#000000', 1)).toBe('rgb(255,255,255)');
  });

  it('renders controls and hides enemy status', () => {
    const drawer = renderToStaticMarkup(
      createElement(LayoutDrawer, {
        settings: applyLayoutPreset(DEFAULT_SETTINGS, 'split'),
        onChange: noop,
        onClose: noop,
      }),
    );
    expect(drawer).toContain('Remove window');
    expect(
      renderToStaticMarkup(
        createElement(CameraPad, { camera: DEFAULT_CAMERA, onCamera: noop }),
      ),
    ).toContain('Tactical');
    const pieces = [
      piece('a', 'w', 'e2'),
      piece('b', 'w', 'd2'),
      piece('x', 'b', 'd5'),
    ];
    const status = (selectedId: string) =>
      renderToStaticMarkup(
        createElement(StatusWindow, {
          config: DEFAULT_SETTINGS.status,
          onFrame: noop,
          pieces,
          roster: [
            seen('a', 'loyal'),
            { ...seen('b', 'wary'), affinities: [], classHeat: [] },
          ],
          fallen: [{ piece: piece('c', 'w', 'c2'), how: 'captured' }],
          manifest,
          side: 'w',
          nameOf: (q) => `N-${q.id}`,
          selectedId,
          onSelect: noop,
        }),
      );
    expect(status('a')).toContain('warm toward N-b');
    expect(status('b')).toContain('No strong bonds');
    expect(status('x')).toContain('loyalties are hidden');
    expect(status('x')).not.toContain('Strain');
  });
});

describe('live arena adapter', () => {
  const nameOf = (_id: string, role: string) => role;
  const actions = (): ArenaActions & { log: string[] } => {
    const log: string[] = [];
    const rec = (k: string) => () => {
      log.push(k);
    };
    return {
      log,
      override: rec('override'),
      replan: rec('replan'),
      acknowledge: rec('ack'),
      step: rec('step'),
      fastForward: rec('ff'),
      exit: rec('exit'),
    };
  };

  it('lists one order per destination and finds a checked king', () => {
    expect(arenaOrders(LivingBoard.standard())).toHaveLength(20);
    const promo = arenaOrders(
      LivingBoard.fromFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1'),
    );
    expect(promo.filter((o) => o.to === 'a8').map((o) => o.san)).toEqual([
      'a8=B',
      'a8=N',
      'a8=Q+',
      'a8=R+',
    ]);
    expect(orderAt(promo, 'a7', 'a8')?.san).toBe('a8=Q+');
    expect(parseComposer('/order a8=N', promo)).toMatchObject({
      kind: 'order',
      order: { san: 'a8=N' },
    });
    expect(parseComposer('a7a8', promo)).toMatchObject({
      kind: 'order',
      order: { san: 'a8=Q+' },
    });
    expect(checkedKing(LivingBoard.standard())).toBeNull();
    expect(
      checkedKing(LivingBoard.fromFen('4k3/8/8/8/8/8/4r3/4K3 w - - 0 1')),
    ).toBe('e1');
  });

  it('turns a real refusal into a prompt wired to the session', async () => {
    const board = LivingBoard.standard();
    const session = new MatchSession({
      seed: 5,
      engine: createFakeEnginePort(),
      initialRoster: createStartingRoster(board, 'w', 20, 0.5).map((q) =>
        q.id === 'w:P:e2' ? { ...q, T_i: -100, M_i: 0, B_i: 100 } : q,
      ),
    });
    const seed = seedFromBoard(session.snapshot().board);
    await session.submitPlayerIntent({ from: 'e2', to: 'e4' });
    const snap = session.snapshot();
    const act = actions();
    const prompt = arenaDecision(snap, nameOf, 'No.', act);
    expect(prompt?.title).toBe('Pawn refuses e4');
    expect(JSON.stringify(prompt?.facts)).not.toMatch(/\d/);
    prompt?.actions.forEach((a) => {
      a.run();
    });
    expect(act.log).toEqual(['replan', 'override']);

    if (snap.pending === null) throw new Error('expected refusal');
    const leaving = arenaDecision(
      { ...snap, pending: { ...snap.pending, verdict: 'DESERTION_MUTINY' } },
      nameOf,
      null,
      act,
    );
    expect(leaving?.actions[0]?.id).toBe('ack');

    const roster = projectOwnRosterObservation({
      board: snap.board,
      side: 'w',
      roster: snap.roster,
    });
    const studio = studioFromMatch({
      seed,
      events: snap.events,
      board: snap.board,
      observation: roster,
      playerSide: 'w',
    });
    const html = renderToStaticMarkup(
      createElement(LiveArena, {
        snapshot: snap,
        session,
        refresh: noop,
        studio,
        seed,
        roster,
        identities: [],
        dialogue: 'No.',
        phase: 'Awaiting your decision',
        subtitle: 'Match 1',
        interactive: false,
        themeId: 'regimental_1776',
        manifest: null,
        onTheme: noop,
        reducedMotion: false,
        onClassic: noop,
        onExit: noop,
        local: [],
        onLocal: noop,
      }),
    );
    expect(html).toContain('Force e4');
    expect(html).toContain('arena-arrow--pending');
    expect(presentationFromMatch(snap.events, seed, 'w')).toEqual([]);
  });

  it('covers succession, endings, and notices', () => {
    const base = {
      phase: 'playing' as const,
      pending: null,
      dialogueCue: null,
      ply: 1,
      winScore: 50,
      dismissed: false,
    };
    const act = actions();
    expect(arenaDecision(base, nameOf, null, act)).toBeNull();
    expect(
      arenaDecision(
        { ...base, phase: 'succession_spectate' },
        nameOf,
        null,
        act,
      )?.actions,
    ).toHaveLength(2);
    const end = (winScore: number, dismissed = false) =>
      arenaDecision(
        { ...base, phase: 'game_over', winScore, dismissed },
        nameOf,
        null,
        act,
      )?.title;
    expect(new Set([end(100), end(0), end(50), end(100, true)]).size).toBe(4);
    expect(
      arenaDecision({ ...base, phase: 'rout' }, nameOf, null, act)?.title,
    ).toMatch(/broken/);
    expect(arenaNotice(base, [], nameOf, null, false)?.id).toBe('opening');
    expect(arenaNotice(base, [], nameOf, null, true)?.kicker).toBe('Check');
    expect(
      arenaNotice({ ...base, ply: 3 }, [], nameOf, null, false),
    ).toBeNull();
    const quiet = arenaNotice(
      {
        ...base,
        ply: 3,
        dialogueCue: { eventKind: 'quiet_quit', pieceId: 'a', san: 'e4' },
      },
      [seen('a', 'wary')],
      nameOf,
      null,
      false,
    );
    expect(quiet?.facts[0]?.value).toBe('wary');
  });
});

describe('arena clip selection', () => {
  const capture: Parameters<typeof selectBeatClips>[0] = {
    key: 'b3',
    kind: 'capture',
    pieceId: 'atk',
    victimId: 'vic',
    from: 'e2',
    to: 'd3',
  };

  it('pairs victor and victim clips for a capture beat', () => {
    expect(selectBeatClips(capture, false)).toEqual([
      { kind: 'clip', pieceId: 'atk', clip: 'capture_victor' },
      { kind: 'clip', pieceId: 'vic', clip: 'capture_victim' },
    ]);
  });

  it('plays Classic Purist slide and tip for a move and a capture', () => {
    expect(
      selectBeatClips(
        { key: 'b1', kind: 'move', pieceId: 'atk', from: 'e2', to: 'e4' },
        false,
        'classic_purist',
      ),
    ).toEqual([{ kind: 'clip', pieceId: 'atk', clip: 'slide' }]);
    expect(selectBeatClips(capture, false, 'classic_purist')).toEqual([
      { kind: 'clip', pieceId: 'atk', clip: 'slide' },
      { kind: 'clip', pieceId: 'vic', clip: 'tip' },
    ]);
  });

  it('selects the destination still when motion is reduced', () => {
    expect(selectBeatClips(capture, true)).toEqual([
      { kind: 'still', pieceId: 'atk' },
      { kind: 'still', pieceId: 'vic' },
    ]);
    expect(
      selectBeatClips(
        { key: 'b1', kind: 'move', pieceId: 'atk', from: 'e2', to: 'e4' },
        true,
      ),
    ).toEqual([{ kind: 'still', pieceId: 'atk' }]);
  });

  it('names an enemy by the theme role and keeps private bands off the lookup', () => {
    const military = parseThemeManifest(
      JSON.parse(
        readFileSync('public/assets/themes/military/manifest.json', 'utf8'),
      ),
    );
    const nameOf = makeNameLookup(new Map(), military, 'w');
    const enemy = piece('x', 'b', 'e7', 'Pawn');
    const roleName = military.pieces.find(
      (entry) => entry.role === 'Pawn',
    )?.name;
    expect(roleName).toBeDefined();
    expect(nameOf(enemy)).toBe(roleName);
    expect(nameOf(enemy)).not.toMatch(/trust|morale|Enemy/i);
  });

  it('loads processed clip frames under the kebab-case pack names', () => {
    expect(clipFrameFile('w', 'King', 'capture_victor', 1)).toBe(
      'white-king-capture-victor-01.png',
    );
    expect(clipFrameFile('b', 'Pawn', 'capture_victim', 2)).toBe(
      'black-pawn-capture-victim-02.png',
    );
  });
});
