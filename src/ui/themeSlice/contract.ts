/**
 * Presentation contract for the theme studio.
 *
 * This module is a view over events the match already logs. It does not
 * write psychology, orchestration, or persistence. Numbers from the match
 * log never cross this boundary: moods, loyalty, and knowledge are words.
 *
 * Theme JSON is a skin (names, colors, anchors, animation presets, quips).
 * It is not an ADR 0023 content pack and it does not satisfy D223.
 * Situation-key dialogue stays in `src/narrative/packs/`.
 */

export const THEME_SET_IDS = [
  'regimental_1776',
  'classic_staunton',
  'military',
  'medieval',
  'corporate',
  'classic_purist',
] as const;
export type ThemeSetId = (typeof THEME_SET_IDS)[number];

export const PIECE_ROLES = [
  'King',
  'Queen',
  'Rook',
  'Bishop',
  'Knight',
  'Pawn',
] as const;
export type PieceRoleName = (typeof PIECE_ROLES)[number];

export const THEME_TILE = { width: 256, height: 320 } as const;

export const PIECE_MOODS = [
  'idle',
  'smug',
  'panicked',
  'defiant',
  'mutinous',
] as const;
export type PieceMood = (typeof PIECE_MOODS)[number];

/** Shared arena clip ids. Mood stills remain the idle board contract. */
export const CHARACTER_CLIP_IDS = [
  'enter',
  'walk',
  'refuse',
  'capture_victor',
  'capture_victim',
  'promote',
  'desert',
  'victory',
  'mourn',
] as const;

/** Classic Purist has no limbs: place, slide, and tip replace walk and capture. */
export const PURIST_CLIP_IDS = [
  'enter',
  'place',
  'slide',
  'refuse',
  'tip',
  'promote',
  'desert',
  'victory',
  'mourn',
] as const;

export const CLIP_IDS = [
  'enter',
  'walk',
  'place',
  'slide',
  'refuse',
  'capture_victor',
  'capture_victim',
  'tip',
  'promote',
  'desert',
  'victory',
  'mourn',
] as const;
export type ClipId = (typeof CLIP_IDS)[number];

export function clipIdsForSet(setId: string): readonly ClipId[] {
  return setId === 'classic_purist' ? PURIST_CLIP_IDS : CHARACTER_CLIP_IDS;
}

export const CLIP_FPS = 8;
export const CLIP_FRAME_COUNT = 4;

export const LOYALTY_BANDS = ['loyal', 'wary', 'hostile'] as const;
export type LoyaltyBand = (typeof LOYALTY_BANDS)[number];

export const KNOWLEDGE_BANDS = ['sure', 'rumor', 'blind'] as const;
export type KnowledgeBand = (typeof KNOWLEDGE_BANDS)[number];

export const MUTINY_PHASES = [
  'shiver',
  'back_turn',
  'refuse',
  'desert',
] as const;
export type MutinyPhase = (typeof MUTINY_PHASES)[number];

export const QUIP_TRIGGERS = [
  'move',
  'capture',
  'captured',
  'mutiny',
  'loyalty',
  'knowledge',
  'debrief',
  'idle',
] as const;
export type QuipTrigger = (typeof QUIP_TRIGGERS)[number];

/** Ids the studio scripts already emit. Every role in every pack must define them. */
export const REQUIRED_QUIPS = [
  { id: 'move_line', trigger: 'move' },
  { id: 'capture_blow', trigger: 'capture' },
  { id: 'captured_cry', trigger: 'captured' },
  { id: 'mutiny_line', trigger: 'mutiny' },
  { id: 'debrief_line', trigger: 'debrief' },
  { id: 'loyalty_aside', trigger: 'loyalty' },
  { id: 'knowledge_aside', trigger: 'knowledge' },
] as const;

/**
 * Disposition claims banned from player-facing copy.
 * Keep aligned with `BANNED_DISPOSITION_PHRASES` in `src/narrative/traitLeakage.ts`.
 */
export const BANNED_QUIP_PHRASES = [
  'low empathy',
  'high empathy',
  'compassionate leader',
  'empathetic leader',
  'tyrannical leader',
  'supportive leader',
  'cold winner',
] as const;

export class ThemeManifestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ThemeManifestError';
  }
}

export interface AnchorOffset {
  readonly x: number;
  readonly y: number;
}

export interface MoodVisual {
  readonly asset: string;
  readonly badge: string;
  readonly color: string;
}

export interface Quip {
  readonly id: string;
  readonly trigger: QuipTrigger;
  readonly text: string;
}

export interface PieceTheme {
  readonly role: PieceRoleName;
  readonly name: string;
  readonly tagline: string;
  readonly anchor: AnchorOffset;
  readonly moods: Readonly<Record<PieceMood, MoodVisual>>;
  readonly quips: readonly Quip[];
}

export interface AnimationPreset {
  readonly amplitudePx: number;
  readonly periodMs: number;
  readonly travelPx: number;
  readonly rotateDeg: number;
}

export interface AnimationPresets {
  readonly idle_sway: AnimationPreset;
  readonly lunge: AnimationPreset;
  readonly hitstop: AnimationPreset;
  readonly screen_shake: AnimationPreset;
  readonly particle_burst: AnimationPreset;
  readonly mutiny_shiver: AnimationPreset;
  readonly back_turn: AnimationPreset;
}

export interface SpeechBudget {
  readonly maxVisible: number;
  readonly holdMs: number;
  readonly gapMs: number;
}

export interface StagePalette {
  readonly background: string;
  readonly boardLight: string;
  readonly boardDark: string;
  readonly ink: string;
  readonly bubble: string;
  readonly bubbleInk: string;
}

export interface ThemeTile {
  readonly width: number;
  readonly height: number;
}

export interface ThemeClipLibrary {
  readonly fps: number;
  readonly frame_count: number;
  readonly ids: readonly ClipId[];
}

export interface ThemeManifest {
  readonly set_id: string;
  readonly tile: ThemeTile;
  readonly display_name: string;
  readonly tagline: string;
  readonly voice: string;
  readonly stage: StagePalette;
  readonly pieces: readonly PieceTheme[];
  readonly animation_presets: AnimationPresets;
  readonly speech: SpeechBudget;
  /** Extra frames loaded when a beat needs them. Absent on packs without clips. */
  readonly clips?: ThemeClipLibrary;
}

export interface PresentationPiece {
  readonly id: string;
  readonly role: PieceRoleName;
  readonly side: 'w' | 'b';
  readonly square: string;
  readonly mood: PieceMood;
  readonly loyalty: LoyaltyBand;
  readonly knowledge: KnowledgeBand;
  readonly onBoard: boolean;
}

export interface Lunge {
  readonly pieceId: string;
  readonly from: string;
  readonly to: string;
}

export type PresentationEvent =
  | {
      readonly type: 'snapshot';
      readonly fen: string;
      readonly pieces: readonly PresentationPiece[];
    }
  | {
      readonly type: 'move';
      readonly ply: number;
      readonly san: string;
      readonly pieceId: string;
      readonly from: string;
      readonly to: string;
      readonly mood: PieceMood;
    }
  | {
      readonly type: 'mood';
      readonly pieceId: string;
      readonly mood: PieceMood;
      readonly cause: string;
    }
  | {
      readonly type: 'knowledge';
      readonly pieceId: string;
      readonly band: KnowledgeBand;
      readonly cause: string;
    }
  | {
      readonly type: 'loyalty';
      readonly pieceId: string;
      readonly band: LoyaltyBand;
      readonly cause: string;
    }
  | {
      readonly type: 'mutiny';
      readonly pieceId: string;
      readonly phase: MutinyPhase;
      readonly cause: string;
    }
  | {
      readonly type: 'capture';
      readonly ply: number;
      readonly attackerId: string;
      readonly victimId: string;
      readonly from: string;
      readonly square: string;
    }
  | {
      readonly type: 'debrief';
      readonly title: string;
      readonly lines: readonly {
        readonly pieceId: string;
        readonly quipId: string;
      }[];
    }
  | {
      readonly type: 'quip';
      readonly pieceId: string;
      readonly quipId: string;
    }
  | {
      readonly type: 'promote';
      readonly pieceId: string;
      readonly cause: string;
    }
  | {
      readonly type: 'mourn';
      readonly pieceId: string;
      readonly mournedId: string;
      readonly cause: string;
    }
  | {
      readonly type: 'terminal';
      readonly pieceId: string;
      readonly outcome: 'victory' | 'mourn';
      readonly cause: string;
    };

export interface PresentationEnvelope {
  readonly seq: number;
  readonly event: PresentationEvent;
}

export interface SpeechItem {
  readonly key: string;
  readonly pieceId: string;
  readonly quipId: string;
  readonly square: string;
}

export interface StudioBoardState {
  readonly fen: string;
  readonly pieces: readonly PresentationPiece[];
  readonly speech: readonly SpeechItem[];
  readonly shakeToken: number;
  readonly lunge: Lunge | null;
  readonly mutinyPhase: Readonly<Record<string, MutinyPhase>>;
}

export const EMPTY_STUDIO: StudioBoardState = {
  fen: '',
  pieces: [],
  speech: [],
  shakeToken: 0,
  lunge: null,
  mutinyPhase: {},
};

export interface StudioFeed {
  subscribe(listener: (envelope: PresentationEnvelope) => void): () => void;
  playCapture(): void;
  playMutiny(): void;
  /** Drop beats that have not been delivered yet. */
  stop(): void;
  dispose(): void;
}

const PRESET_KEYS = [
  'idle_sway',
  'lunge',
  'hitstop',
  'screen_shake',
  'particle_burst',
  'mutiny_shiver',
  'back_turn',
] as const;

const STAGE_KEYS = [
  'background',
  'boardLight',
  'boardDark',
  'ink',
  'bubble',
  'bubbleInk',
] as const;

const HEX = /^#[0-9a-fA-F]{6}$/;
const SET_ID = /^[a-z0-9_]+$/;
const QUIP_ID = /^[a-z0-9_]+$/;
const SQUARE = /^[a-h][1-8]$/;
const ARITHMETIC_LEAK =
  /\b(trust|morale|trauma|utility|credence|t_i|m_i|b_i)\b[^.]{0,24}-?\d/i;

export function themeManifestUrl(setId: string): string {
  return `/assets/themes/${setId}/manifest.json`;
}

/** Resolve a mood asset path from a theme manifest into a browser URL. */
export function resolveThemeAssetUrl(
  setId: string,
  asset: string,
  side?: 'w' | 'b',
): string {
  const sided =
    side === undefined
      ? asset
      : asset.replaceAll('{side}', side === 'w' ? 'white' : 'black');
  if (sided.startsWith('/') || sided.startsWith('https://')) {
    return sided;
  }
  return `/assets/themes/${setId}/${sided}`;
}

export function clipFrameFile(
  side: 'w' | 'b',
  role: PieceRoleName,
  clip: ClipId,
  frame: number,
): string {
  const sided = side === 'w' ? 'white' : 'black';
  const ff = String(frame).padStart(2, '0');
  // The sprite pipeline kebab-cases source names, so capture_victor ships as capture-victor.
  const fileClip = clip.replaceAll('_', '-');
  return `${sided}-${role.toLowerCase()}-${fileClip}-${ff}.png`;
}

export function resolveClipFrameUrl(
  setId: string,
  side: 'w' | 'b',
  role: PieceRoleName,
  clip: ClipId,
  frame: number,
): string {
  return `/assets/packs/${setId}/${clipFrameFile(side, role, clip, frame)}`;
}

export function themeDisplayName(setId: ThemeSetId): string {
  switch (setId) {
    case 'regimental_1776':
      return 'Regimental 1776';
    case 'classic_staunton':
      return 'Classic Staunton';
    case 'military':
      return 'Military';
    case 'medieval':
      return 'Medieval';
    case 'corporate':
      return 'Corporate';
    case 'classic_purist':
      return 'Classic Purist';
    default: {
      const neverId: never = setId;
      return neverId;
    }
  }
}

export function roleTheme(
  manifest: ThemeManifest,
  role: PieceRoleName,
): PieceTheme {
  const found = manifest.pieces.find((piece) => piece.role === role);
  if (found === undefined) {
    throw new ThemeManifestError(`Missing role ${role}`);
  }
  return found;
}

export function quipById(piece: PieceTheme, quipId: string): Quip | null {
  return piece.quips.find((quip) => quip.id === quipId) ?? null;
}

export function visibleSpeech(
  speech: readonly SpeechItem[],
  maxVisible: number,
): readonly SpeechItem[] {
  if (!Number.isInteger(maxVisible) || maxVisible <= 0) return [];
  if (speech.length <= maxVisible) return speech;
  return speech.slice(speech.length - maxVisible);
}

/** Delay before the nth line of a batch that arrived together. */
export function speechStartDelay(indexInBatch: number, gapMs: number): number {
  if (!Number.isInteger(indexInBatch) || indexInBatch <= 0) return 0;
  if (!Number.isInteger(gapMs) || gapMs <= 0) return 0;
  return indexInBatch * gapMs;
}

/** Hold the board until the last staggered line has had its full hold. */
export function speechClearMs(
  holdMs: number,
  gapMs: number,
  visibleCount: number,
): number {
  const tail = Math.max(0, visibleCount - 1) * Math.max(0, gapMs);
  return holdMs + tail;
}

/** Later mutiny beats stay turned away; only the shiver beat trembles. */
export function isTurnedAway(phase: MutinyPhase | undefined): boolean {
  return phase === 'back_turn' || phase === 'refuse' || phase === 'desert';
}

export function isShivering(phase: MutinyPhase | undefined): boolean {
  return phase === 'shiver';
}

export function parseThemeManifest(input: unknown): ThemeManifest {
  const record = asRecord(input);
  if (record === null) fail('manifest', 'expected an object');
  const required = [
    'set_id',
    'tile',
    'display_name',
    'tagline',
    'voice',
    'stage',
    'pieces',
    'animation_presets',
    'speech',
  ];
  requireKeys(
    record,
    record['clips'] === undefined ? required : [...required, 'clips'],
  );

  const setId = parseBoundedString(record['set_id'], 1, 40, 'set_id');
  if (!SET_ID.test(setId))
    fail('set_id', 'use lowercase letters, digits, underscore');

  const tile = parseTile(record['tile']);
  const stage = parseStage(record['stage']);
  const pieces = parsePieces(record['pieces']);
  const animation = parsePresets(record['animation_presets']);
  const speech = parseSpeech(record['speech']);

  return {
    set_id: setId,
    tile,
    display_name: parseBoundedString(
      record['display_name'],
      1,
      60,
      'display_name',
    ),
    tagline: parseBoundedString(record['tagline'], 8, 140, 'tagline'),
    voice: parseBoundedString(record['voice'], 8, 280, 'voice'),
    stage,
    pieces,
    animation_presets: animation,
    speech,
    ...(record['clips'] === undefined
      ? {}
      : { clips: parseClipLibrary(record['clips'], setId) }),
  };
}

export function parsePresentationEnvelope(
  input: unknown,
): PresentationEnvelope | null {
  const record = asRecord(input);
  if (record === null) return null;
  if (!hasOnly(record, ['seq', 'event'])) return null;
  const seq = parseInteger(record['seq'], 1, 1_000_000);
  if (seq === null) return null;
  const event = parsePresentationEvent(record['event']);
  if (event === null) return null;
  return { seq, event };
}

export function applyPresentation(
  state: StudioBoardState,
  event: PresentationEvent,
): StudioBoardState {
  switch (event.type) {
    case 'snapshot':
      return {
        fen: event.fen,
        pieces: event.pieces.map((piece) => ({ ...piece })),
        speech: [],
        shakeToken: 0,
        lunge: null,
        mutinyPhase: {},
      };
    case 'move': {
      // A capture beat removes the victim. Until then the mover stays put,
      // so two on-board pieces never share the destination square.
      const blocked = state.pieces.some(
        (piece) =>
          piece.onBoard &&
          piece.id !== event.pieceId &&
          piece.square === event.to,
      );
      return mapOrSame(state, event.pieceId, (piece) => ({
        ...piece,
        square: blocked ? piece.square : event.to,
        mood: event.mood,
        onBoard: true,
      }));
    }
    case 'mood':
      return mapOrSame(state, event.pieceId, (piece) => ({
        ...piece,
        mood: event.mood,
      }));
    case 'knowledge':
      return mapOrSame(state, event.pieceId, (piece) => ({
        ...piece,
        knowledge: event.band,
      }));
    case 'loyalty':
      return mapOrSame(state, event.pieceId, (piece) => ({
        ...piece,
        loyalty: event.band,
      }));
    case 'mutiny':
      return applyMutiny(state, event);
    case 'capture':
      return applyCapture(state, event);
    case 'quip':
      return appendSpeech(state, event.pieceId, event.quipId);
    case 'promote':
      return mapOrSame(state, event.pieceId, (piece) => ({
        ...piece,
        mood: 'smug',
      }));
    case 'mourn':
    case 'terminal':
      return state;
    case 'debrief':
      return event.lines.reduce<StudioBoardState>(
        (next, line) => appendSpeech(next, line.pieceId, line.quipId),
        clearLunge(state),
      );
    default: {
      const neverEvent: never = event;
      return neverEvent;
    }
  }
}

function applyMutiny(
  state: StudioBoardState,
  event: Extract<PresentationEvent, { type: 'mutiny' }>,
): StudioBoardState {
  const pieces = mapPieces(state.pieces, event.pieceId, (piece) => ({
    ...piece,
    ...(event.phase === 'desert'
      ? { onBoard: false, mood: 'mutinous' as const }
      : {}),
  }));
  if (pieces === null) return state;
  return {
    ...clearLunge(state),
    pieces,
    mutinyPhase: { ...state.mutinyPhase, [event.pieceId]: event.phase },
  };
}

function applyCapture(
  state: StudioBoardState,
  event: Extract<PresentationEvent, { type: 'capture' }>,
): StudioBoardState {
  let attackerFound = false;
  let victimFound = false;
  const pieces = state.pieces.map((piece) => {
    if (piece.id === event.attackerId) {
      attackerFound = true;
      return { ...piece, square: event.square, onBoard: true };
    }
    if (piece.id === event.victimId) {
      victimFound = true;
      return { ...piece, square: event.square, onBoard: false };
    }
    return piece;
  });
  if (!attackerFound || !victimFound) return state;
  return {
    ...state,
    pieces,
    shakeToken: state.shakeToken + 1,
    lunge: {
      pieceId: event.attackerId,
      from: event.from,
      to: event.square,
    },
  };
}

function appendSpeech(
  state: StudioBoardState,
  pieceId: string,
  quipId: string,
): StudioBoardState {
  const speaker = state.pieces.find((piece) => piece.id === pieceId);
  const item: SpeechItem = {
    key: `${state.speech.length}:${pieceId}:${quipId}`,
    pieceId,
    quipId,
    square: speaker?.square ?? '',
  };
  return { ...clearLunge(state), speech: [...state.speech, item] };
}

function mapOrSame(
  state: StudioBoardState,
  pieceId: string,
  update: (piece: PresentationPiece) => PresentationPiece,
): StudioBoardState {
  const pieces = mapPieces(state.pieces, pieceId, update);
  if (pieces === null) return state;
  return { ...clearLunge(state), pieces };
}

function clearLunge(state: StudioBoardState): StudioBoardState {
  if (state.lunge === null) return state;
  return { ...state, lunge: null };
}

function mapPieces(
  pieces: readonly PresentationPiece[],
  pieceId: string,
  update: (piece: PresentationPiece) => PresentationPiece,
): readonly PresentationPiece[] | null {
  let found = false;
  const next = pieces.map((piece) => {
    if (piece.id !== pieceId) return piece;
    found = true;
    return update(piece);
  });
  return found ? next : null;
}

function parsePieces(input: unknown): readonly PieceTheme[] {
  if (!Array.isArray(input) || input.length !== PIECE_ROLES.length) {
    fail('pieces', 'expected one entry for every role');
  }
  const pieces = input.map((entry, index) => parsePiece(entry, index));
  const roles = pieces.map((piece) => piece.role);
  for (const role of PIECE_ROLES) {
    if (!roles.includes(role)) fail('pieces', `missing ${role}`);
  }
  if (new Set(roles).size !== roles.length) fail('pieces', 'duplicate role');
  return pieces;
}

function parsePiece(input: unknown, index: number): PieceTheme {
  const path = `pieces[${index}]`;
  const record = asRecord(input);
  if (record === null) fail(path, 'expected an object');
  requireKeys(record, ['role', 'name', 'tagline', 'anchor', 'moods', 'quips']);
  const role = parseEnum(record['role'], PIECE_ROLES, `${path}.role`);
  const moods = parseMoods(record['moods'], `${path}.moods`);
  const colors = PIECE_MOODS.map((mood) => moods[mood].color.toLowerCase());
  if (new Set(colors).size !== colors.length) {
    fail(`${path}.moods`, 'mood colors must be distinct');
  }
  return {
    role,
    name: parseBoundedString(record['name'], 1, 40, `${path}.name`),
    tagline: parseBoundedString(record['tagline'], 8, 140, `${path}.tagline`),
    anchor: parseAnchor(record['anchor'], `${path}.anchor`),
    moods,
    quips: parseQuips(record['quips'], `${path}.quips`),
  };
}

function parseMoods(
  input: unknown,
  path: string,
): Readonly<Record<PieceMood, MoodVisual>> {
  const record = asRecord(input);
  if (record === null) fail(path, 'expected an object');
  requireKeys(record, PIECE_MOODS);
  const moods = {} as Record<PieceMood, MoodVisual>;
  for (const mood of PIECE_MOODS) {
    moods[mood] = parseMood(record[mood], `${path}.${mood}`);
  }
  return moods;
}

function parseMood(input: unknown, path: string): MoodVisual {
  const record = asRecord(input);
  if (record === null) fail(path, 'expected an object');
  requireKeys(record, ['asset', 'badge', 'color']);
  const color = parseBoundedString(record['color'], 7, 7, `${path}.color`);
  if (!HEX.test(color)) fail(`${path}.color`, 'expected #rrggbb');
  return {
    asset: parseBoundedString(record['asset'], 1, 120, `${path}.asset`),
    badge: parseBoundedString(record['badge'], 1, 16, `${path}.badge`),
    color,
  };
}

function parseQuips(input: unknown, path: string): readonly Quip[] {
  if (!Array.isArray(input)) fail(path, 'expected an array');
  const quips = input.map((entry, index) =>
    parseQuip(entry, `${path}[${index}]`),
  );
  const ids = quips.map((quip) => quip.id);
  if (new Set(ids).size !== ids.length) fail(path, 'duplicate quip id');
  for (const required of REQUIRED_QUIPS) {
    const found = quips.find((quip) => quip.id === required.id);
    if (found === undefined) fail(path, `missing ${required.id}`);
    if (found.trigger !== required.trigger) {
      fail(path, `${required.id} must trigger ${required.trigger}`);
    }
  }
  return quips;
}

function parseQuip(input: unknown, path: string): Quip {
  const record = asRecord(input);
  if (record === null) fail(path, 'expected an object');
  requireKeys(record, ['id', 'trigger', 'text']);
  const id = parseBoundedString(record['id'], 1, 40, `${path}.id`);
  if (!QUIP_ID.test(id))
    fail(`${path}.id`, 'use lowercase letters, digits, underscore');
  const text = parseBoundedString(record['text'], 8, 180, `${path}.text`);
  assertPresentable(text, `${path}.text`);
  return {
    id,
    trigger: parseEnum(record['trigger'], QUIP_TRIGGERS, `${path}.trigger`),
    text,
  };
}

function parseAnchor(input: unknown, path: string): AnchorOffset {
  const record = asRecord(input);
  if (record === null) fail(path, 'expected an object');
  requireKeys(record, ['x', 'y']);
  const x = parseInteger(record['x'], -32, 32);
  const y = parseInteger(record['y'], -32, 32);
  if (x === null || y === null)
    fail(path, 'x and y are integers from -32 to 32');
  return { x, y };
}

function parsePresets(input: unknown): AnimationPresets {
  const record = asRecord(input);
  if (record === null) fail('animation_presets', 'expected an object');
  requireKeys(record, PRESET_KEYS);
  const presets = {} as Record<(typeof PRESET_KEYS)[number], AnimationPreset>;
  for (const key of PRESET_KEYS) {
    presets[key] = parsePreset(record[key], `animation_presets.${key}`);
  }
  return presets;
}

function parsePreset(input: unknown, path: string): AnimationPreset {
  const record = asRecord(input);
  if (record === null) fail(path, 'expected an object');
  requireKeys(record, ['amplitudePx', 'periodMs', 'travelPx', 'rotateDeg']);
  const amplitudePx = parseInteger(record['amplitudePx'], 0, 64);
  const periodMs = parseInteger(record['periodMs'], 40, 8000);
  const travelPx = parseInteger(record['travelPx'], 0, 80);
  const rotateDeg = parseInteger(record['rotateDeg'], 0, 360);
  if (
    amplitudePx === null ||
    periodMs === null ||
    travelPx === null ||
    rotateDeg === null
  ) {
    fail(path, 'preset fields are out of range');
  }
  return { amplitudePx, periodMs, travelPx, rotateDeg };
}

function parseSpeech(input: unknown): SpeechBudget {
  const record = asRecord(input);
  if (record === null) fail('speech', 'expected an object');
  requireKeys(record, ['maxVisible', 'holdMs', 'gapMs']);
  const maxVisible = parseInteger(record['maxVisible'], 1, 4);
  const holdMs = parseInteger(record['holdMs'], 400, 8000);
  const gapMs = parseInteger(record['gapMs'], 0, 2000);
  if (maxVisible === null || holdMs === null || gapMs === null) {
    fail('speech', 'speech budget is out of range');
  }
  return { maxVisible, holdMs, gapMs };
}

function parseTile(input: unknown): ThemeTile {
  const record = asRecord(input);
  if (record === null) fail('tile', 'expected an object');
  requireKeys(record, ['width', 'height']);
  const width = parseInteger(record['width'], 1, 1024);
  const height = parseInteger(record['height'], 1, 1024);
  if (width !== THEME_TILE.width || height !== THEME_TILE.height) {
    fail(
      'tile',
      `expected ${THEME_TILE.width}x${THEME_TILE.height}, got ${String(record['width'])}x${String(record['height'])}`,
    );
  }
  return { width: THEME_TILE.width, height: THEME_TILE.height };
}

function parseStage(input: unknown): StagePalette {
  const record = asRecord(input);
  if (record === null) fail('stage', 'expected an object');
  requireKeys(record, STAGE_KEYS);
  const stage = {} as Record<(typeof STAGE_KEYS)[number], string>;
  for (const key of STAGE_KEYS) {
    const color = parseBoundedString(record[key], 7, 7, `stage.${key}`);
    if (!HEX.test(color)) fail(`stage.${key}`, 'expected #rrggbb');
    stage[key] = color;
  }
  if (stage.boardLight.toLowerCase() === stage.boardDark.toLowerCase()) {
    fail('stage', 'boardLight and boardDark must differ');
  }
  if (stage.background.toLowerCase() === stage.ink.toLowerCase()) {
    fail('stage', 'background and ink must differ');
  }
  if (stage.bubble.toLowerCase() === stage.bubbleInk.toLowerCase()) {
    fail('stage', 'bubble and bubbleInk must differ');
  }
  return stage;
}

function parsePresentationEvent(input: unknown): PresentationEvent | null {
  const record = asRecord(input);
  if (record === null) return null;
  const type = record['type'];
  if (typeof type !== 'string') return null;
  switch (type) {
    case 'snapshot':
      return parseSnapshot(record);
    case 'move':
      return parseMove(record);
    case 'mood':
      return parseMoodEvent(record);
    case 'knowledge':
      return parseKnowledgeEvent(record);
    case 'loyalty':
      return parseLoyaltyEvent(record);
    case 'mutiny':
      return parseMutinyEvent(record);
    case 'capture':
      return parseCapture(record);
    case 'debrief':
      return parseDebrief(record);
    case 'quip':
      return parseQuipEvent(record);
    case 'promote':
      return parsePromoteEvent(record);
    case 'mourn':
      return parseMournEvent(record);
    case 'terminal':
      return parseTerminalEvent(record);
    default:
      return null;
  }
}

function parseSnapshot(
  record: Record<string, unknown>,
): PresentationEvent | null {
  if (!hasOnly(record, ['type', 'fen', 'pieces'])) return null;
  if (typeof record['fen'] !== 'string' || record['fen'].length < 10)
    return null;
  if (!Array.isArray(record['pieces'])) return null;
  const pieces: PresentationPiece[] = [];
  for (const entry of record['pieces']) {
    const piece = parsePresentationPiece(entry);
    if (piece === null) return null;
    pieces.push(piece);
  }
  return { type: 'snapshot', fen: record['fen'], pieces };
}

function parsePresentationPiece(input: unknown): PresentationPiece | null {
  const record = asRecord(input);
  if (record === null) return null;
  if (
    !hasOnly(record, [
      'id',
      'role',
      'side',
      'square',
      'mood',
      'loyalty',
      'knowledge',
      'onBoard',
    ])
  ) {
    return null;
  }
  if (!isShortId(record['id'])) return null;
  if (!isMember(record['role'], PIECE_ROLES)) return null;
  if (record['side'] !== 'w' && record['side'] !== 'b') return null;
  if (!isSquare(record['square'])) return null;
  if (!isMember(record['mood'], PIECE_MOODS)) return null;
  if (!isMember(record['loyalty'], LOYALTY_BANDS)) return null;
  if (!isMember(record['knowledge'], KNOWLEDGE_BANDS)) return null;
  if (typeof record['onBoard'] !== 'boolean') return null;
  return {
    id: record['id'],
    role: record['role'],
    side: record['side'],
    square: record['square'],
    mood: record['mood'],
    loyalty: record['loyalty'],
    knowledge: record['knowledge'],
    onBoard: record['onBoard'],
  };
}

function parseMove(record: Record<string, unknown>): PresentationEvent | null {
  if (
    !hasOnly(record, ['type', 'ply', 'san', 'pieceId', 'from', 'to', 'mood'])
  ) {
    return null;
  }
  const ply = parseInteger(record['ply'], 0, 1000);
  if (ply === null || !isShortId(record['pieceId'])) return null;
  if (typeof record['san'] !== 'string' || record['san'].length < 2)
    return null;
  if (!isSquare(record['from']) || !isSquare(record['to'])) return null;
  if (!isMember(record['mood'], PIECE_MOODS)) return null;
  return {
    type: 'move',
    ply,
    san: record['san'],
    pieceId: record['pieceId'],
    from: record['from'],
    to: record['to'],
    mood: record['mood'],
  };
}

function parseMoodEvent(
  record: Record<string, unknown>,
): PresentationEvent | null {
  if (!hasOnly(record, ['type', 'pieceId', 'mood', 'cause'])) return null;
  if (!isShortId(record['pieceId']) || !isMember(record['mood'], PIECE_MOODS)) {
    return null;
  }
  if (!isCause(record['cause'])) return null;
  return {
    type: 'mood',
    pieceId: record['pieceId'],
    mood: record['mood'],
    cause: record['cause'],
  };
}

function parseKnowledgeEvent(
  record: Record<string, unknown>,
): PresentationEvent | null {
  if (!hasOnly(record, ['type', 'pieceId', 'band', 'cause'])) return null;
  if (
    !isShortId(record['pieceId']) ||
    !isMember(record['band'], KNOWLEDGE_BANDS)
  ) {
    return null;
  }
  if (!isCause(record['cause'])) return null;
  return {
    type: 'knowledge',
    pieceId: record['pieceId'],
    band: record['band'],
    cause: record['cause'],
  };
}

function parseLoyaltyEvent(
  record: Record<string, unknown>,
): PresentationEvent | null {
  if (!hasOnly(record, ['type', 'pieceId', 'band', 'cause'])) return null;
  if (
    !isShortId(record['pieceId']) ||
    !isMember(record['band'], LOYALTY_BANDS)
  ) {
    return null;
  }
  if (!isCause(record['cause'])) return null;
  return {
    type: 'loyalty',
    pieceId: record['pieceId'],
    band: record['band'],
    cause: record['cause'],
  };
}

function parseMutinyEvent(
  record: Record<string, unknown>,
): PresentationEvent | null {
  if (!hasOnly(record, ['type', 'pieceId', 'phase', 'cause'])) return null;
  if (
    !isShortId(record['pieceId']) ||
    !isMember(record['phase'], MUTINY_PHASES)
  ) {
    return null;
  }
  if (!isCause(record['cause'])) return null;
  return {
    type: 'mutiny',
    pieceId: record['pieceId'],
    phase: record['phase'],
    cause: record['cause'],
  };
}

function parseCapture(
  record: Record<string, unknown>,
): PresentationEvent | null {
  if (
    !hasOnly(record, [
      'type',
      'ply',
      'attackerId',
      'victimId',
      'from',
      'square',
    ])
  ) {
    return null;
  }
  const ply = parseInteger(record['ply'], 0, 1000);
  if (ply === null) return null;
  if (!isShortId(record['attackerId']) || !isShortId(record['victimId'])) {
    return null;
  }
  if (!isSquare(record['from']) || !isSquare(record['square'])) return null;
  return {
    type: 'capture',
    ply,
    attackerId: record['attackerId'],
    victimId: record['victimId'],
    from: record['from'],
    square: record['square'],
  };
}

function parseDebrief(
  record: Record<string, unknown>,
): PresentationEvent | null {
  if (!hasOnly(record, ['type', 'title', 'lines'])) return null;
  if (typeof record['title'] !== 'string' || record['title'].length < 3) {
    return null;
  }
  if (!Array.isArray(record['lines'])) return null;
  const lines: { pieceId: string; quipId: string }[] = [];
  for (const entry of record['lines']) {
    const line = asRecord(entry);
    if (line === null || !hasOnly(line, ['pieceId', 'quipId'])) return null;
    if (!isShortId(line['pieceId']) || typeof line['quipId'] !== 'string') {
      return null;
    }
    lines.push({ pieceId: line['pieceId'], quipId: line['quipId'] });
  }
  return { type: 'debrief', title: record['title'], lines };
}

function parseQuipEvent(
  record: Record<string, unknown>,
): PresentationEvent | null {
  if (!hasOnly(record, ['type', 'pieceId', 'quipId'])) return null;
  if (!isShortId(record['pieceId']) || typeof record['quipId'] !== 'string') {
    return null;
  }
  return {
    type: 'quip',
    pieceId: record['pieceId'],
    quipId: record['quipId'],
  };
}

function parseClipLibrary(input: unknown, setId: string): ThemeClipLibrary {
  const record = asRecord(input);
  if (record === null) fail('clips', 'expected an object');
  requireKeys(record, ['fps', 'frame_count', 'ids']);
  const fps = parseInteger(record['fps'], 1, 24);
  const frameCount = parseInteger(record['frame_count'], 1, 16);
  if (fps === null) fail('clips.fps', 'expected an integer 1..24');
  if (frameCount === null)
    fail('clips.frame_count', 'expected an integer 1..16');
  if (!Array.isArray(record['ids'])) fail('clips.ids', 'expected an array');
  const ids = record['ids'].map((id, index) =>
    parseEnum(id, CLIP_IDS, `clips.ids[${String(index)}]`),
  );
  if (new Set(ids).size !== ids.length) fail('clips.ids', 'duplicate clip id');
  for (const clip of clipIdsForSet(setId)) {
    if (!ids.includes(clip)) fail('clips.ids', `missing ${clip}`);
  }
  return { fps, frame_count: frameCount, ids };
}

function parsePromoteEvent(
  record: Record<string, unknown>,
): PresentationEvent | null {
  if (!hasOnly(record, ['type', 'pieceId', 'cause'])) return null;
  if (!isShortId(record['pieceId']) || !isCause(record['cause'])) return null;
  return {
    type: 'promote',
    pieceId: record['pieceId'],
    cause: record['cause'],
  };
}

function parseMournEvent(
  record: Record<string, unknown>,
): PresentationEvent | null {
  if (!hasOnly(record, ['type', 'pieceId', 'mournedId', 'cause'])) return null;
  if (!isShortId(record['pieceId']) || !isShortId(record['mournedId'])) {
    return null;
  }
  if (!isCause(record['cause'])) return null;
  return {
    type: 'mourn',
    pieceId: record['pieceId'],
    mournedId: record['mournedId'],
    cause: record['cause'],
  };
}

function parseTerminalEvent(
  record: Record<string, unknown>,
): PresentationEvent | null {
  if (!hasOnly(record, ['type', 'pieceId', 'outcome', 'cause'])) return null;
  if (!isShortId(record['pieceId'])) return null;
  if (record['outcome'] !== 'victory' && record['outcome'] !== 'mourn') {
    return null;
  }
  if (!isCause(record['cause'])) return null;
  return {
    type: 'terminal',
    pieceId: record['pieceId'],
    outcome: record['outcome'],
    cause: record['cause'],
  };
}

function assertPresentable(text: string, path: string): void {
  const lower = text.toLowerCase();
  for (const phrase of BANNED_QUIP_PHRASES) {
    if (lower.includes(phrase)) fail(path, `banned phrase "${phrase}"`);
  }
  if (ARITHMETIC_LEAK.test(text)) fail(path, 'quips must not print scores');
}

function parseBoundedString(
  input: unknown,
  min: number,
  max: number,
  path: string,
): string {
  if (typeof input !== 'string') fail(path, 'expected a string');
  const trimmed = input.trim();
  if (trimmed.length < min || trimmed.length > max) {
    fail(path, `length must be ${min}..${max}`);
  }
  return trimmed;
}

function parseEnum<T extends string>(
  input: unknown,
  allowed: readonly T[],
  path: string,
): T {
  if (typeof input !== 'string' || !allowed.includes(input as T)) {
    fail(path, `expected one of ${allowed.join(', ')}`);
  }
  return input as T;
}

function parseInteger(input: unknown, min: number, max: number): number | null {
  if (typeof input !== 'number' || !Number.isInteger(input)) return null;
  if (input < min || input > max) return null;
  return input;
}

function asRecord(input: unknown): Record<string, unknown> | null {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }
  return input as Record<string, unknown>;
}

function requireKeys(
  record: Record<string, unknown>,
  keys: readonly string[],
): void {
  const present = Object.keys(record);
  for (const key of keys) {
    if (!present.includes(key)) fail(key, 'missing');
  }
  if (!hasOnly(record, keys)) {
    const extra = present.filter((key) => !keys.includes(key));
    fail(extra[0] ?? 'manifest', 'unknown field');
  }
}

function hasOnly(
  record: Record<string, unknown>,
  keys: readonly string[],
): boolean {
  return Object.keys(record).every((key) => keys.includes(key));
}

function isMember<T extends string>(
  input: unknown,
  allowed: readonly T[],
): input is T {
  return typeof input === 'string' && allowed.includes(input as T);
}

function isSquare(input: unknown): input is string {
  return typeof input === 'string' && SQUARE.test(input);
}

function isShortId(input: unknown): input is string {
  return (
    typeof input === 'string' &&
    input.length > 0 &&
    input.length <= 64 &&
    !/\s/.test(input)
  );
}

function isCause(input: unknown): input is string {
  return typeof input === 'string' && input.length >= 3 && input.length <= 160;
}

function fail(path: string, detail: string): never {
  throw new ThemeManifestError(`${path}: ${detail}`);
}
