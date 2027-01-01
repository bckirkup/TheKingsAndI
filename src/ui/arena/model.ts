/**
 * View model for the arena. Everything here is folded from presentation
 * events and the player's own observation bands. Enemy pieces contribute
 * only what anyone watching the board could see.
 */
import type { ObservationPiece } from '../../orchestration/observation';
import {
  quipById,
  type LoyaltyBand,
  type PieceMood,
  type PieceRoleName,
  type PresentationEvent,
  type PresentationPiece,
  type ThemeManifest,
} from '../themeSlice/contract';
import type { ChatChannel, MarkerMode } from './settings';

export type Side = 'w' | 'b';
export type Tone = 'neutral' | 'good' | 'warn' | 'bad';

export interface ChatLine {
  readonly id: string;
  readonly channel: ChatChannel;
  readonly speaker: string;
  readonly text: string;
  readonly ply: number;
  readonly tone: Tone;
  readonly pieceId: string | null;
  /** Event index. A local line precedes the event at this index. */
  readonly after: number;
}

export interface FallenPiece {
  readonly piece: PresentationPiece;
  readonly how: 'captured' | 'deserted';
}

export interface ArenaBeat {
  readonly key: string;
  readonly kind:
    | 'move'
    | 'capture'
    | 'desert'
    | 'refuse'
    | 'shiver'
    | 'back_turn'
    | 'promote'
    | 'victory'
    | 'mourn';
  readonly pieceId: string;
  readonly from: string;
  readonly to: string;
  readonly victimId?: string;
}

export interface ArenaFeed {
  readonly lines: readonly ChatLine[];
  readonly fallen: readonly FallenPiece[];
  readonly beats: readonly ArenaBeat[];
  readonly length: number;
}

export type NameLookup = (piece: PresentationPiece) => string;

export function makeNameLookup(
  names: ReadonlyMap<string, string>,
  manifest: ThemeManifest | null,
  playerSide: Side,
): NameLookup {
  return (piece) => {
    if (piece.side !== playerSide) {
      return themeOf(manifest, piece.role)?.name ?? piece.role;
    }
    const own = names.get(piece.id);
    if (own !== undefined) return own;
    return themeOf(manifest, piece.role)?.name ?? piece.role;
  };
}

export function themeOf(manifest: ThemeManifest | null, role: PieceRoleName) {
  return manifest?.pieces.find((piece) => piece.role === role);
}

function capitalise(text: string): string {
  const body = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(body) ? body : `${body}.`;
}

interface FoldState {
  readonly pieces: ReadonlyMap<string, PresentationPiece>;
  readonly playerSide: Side;
  readonly nameOf: NameLookup;
  readonly manifest: ThemeManifest | null;
  readonly lines: ChatLine[];
  readonly fallen: FallenPiece[];
  readonly beats: ArenaBeat[];
  /** Counsel lines since the last move, so a shared reaction reads once. */
  readonly shared: Map<string, { at: number; first: string; count: number }>;
  ply: number;
  index: number;
}

function shareCounsel(
  s: FoldState,
  text: string,
  tone: Tone,
  speaker: string,
): boolean {
  const key = `${tone}:${text}`;
  const group = s.shared.get(key);
  if (group === undefined) {
    s.shared.set(key, {
      at: s.lines.length,
      first: speaker,
      count: 1,
    });
    return false;
  }
  const line = s.lines[group.at];
  if (line === undefined) return false;
  group.count += 1;
  const others = group.count - 1;
  s.lines[group.at] = {
    ...line,
    speaker: `${group.first} +${String(others)}`,
  };
  return true;
}

function say(
  s: FoldState,
  channel: ChatChannel,
  pieceId: string | null,
  text: string,
  tone: Tone = 'neutral',
  speaker?: string,
): void {
  const piece = pieceId === null ? undefined : s.pieces.get(pieceId);
  const who = speaker ?? (piece === undefined ? 'Field' : s.nameOf(piece));
  if (channel === 'counsel' && shareCounsel(s, text, tone, who)) return;
  s.lines.push({
    id: `e${String(s.index)}`,
    channel,
    speaker: who,
    text,
    ply: s.ply,
    tone,
    pieceId,
    after: s.index,
  });
}

function beat(
  s: FoldState,
  kind: ArenaBeat['kind'],
  pieceId: string,
  from: string,
  to: string,
  victimId?: string,
): void {
  s.beats.push({
    key: `b${String(s.index)}`,
    kind,
    pieceId,
    from,
    to,
    ...(victimId === undefined ? {} : { victimId }),
  });
}

function isOwn(s: FoldState, id: string): boolean {
  return s.pieces.get(id)?.side === s.playerSide;
}

function nameFor(s: FoldState, id: string): string {
  const piece = s.pieces.get(id);
  return piece === undefined ? 'A piece' : s.nameOf(piece);
}

function fall(s: FoldState, id: string, how: FallenPiece['how']): void {
  const piece = s.pieces.get(id);
  if (piece !== undefined) s.fallen.push({ piece, how });
}

const MOOD_TONE: Readonly<Record<PieceMood, Tone>> = {
  idle: 'neutral',
  smug: 'good',
  panicked: 'warn',
  defiant: 'warn',
  mutinous: 'bad',
};

const LOYALTY_TONE: Readonly<Record<LoyaltyBand, Tone>> = {
  loyal: 'good',
  wary: 'warn',
  hostile: 'bad',
};

function foldMutiny(
  s: FoldState,
  event: Extract<PresentationEvent, { type: 'mutiny' }>,
): void {
  const square = s.pieces.get(event.pieceId)?.square ?? 'e4';
  if (event.phase === 'desert') {
    fall(s, event.pieceId, 'deserted');
    beat(s, 'desert', event.pieceId, square, square);
    say(
      s,
      'battle',
      event.pieceId,
      `${nameFor(s, event.pieceId)} walks off the field.`,
      isOwn(s, event.pieceId) ? 'bad' : 'good',
      'Field',
    );
    return;
  }
  beat(s, event.phase, event.pieceId, square, square);
  if (isOwn(s, event.pieceId)) {
    say(s, 'counsel', event.pieceId, capitalise(event.cause), 'warn');
  }
}

function foldQuip(s: FoldState, pieceId: string, quipId: string): void {
  const piece = s.pieces.get(pieceId);
  if (piece === undefined || piece.side !== s.playerSide) return;
  const theme = themeOf(s.manifest, piece.role);
  const quip = theme === undefined ? null : quipById(theme, quipId);
  if (quip === null) return;
  const tone: Tone =
    quip.trigger === 'capture'
      ? 'good'
      : quip.trigger === 'captured' || quip.trigger === 'mutiny'
        ? 'bad'
        : 'neutral';
  say(s, 'ranks', pieceId, quip.text, tone);
}

function foldEvent(s: FoldState, event: PresentationEvent): void {
  switch (event.type) {
    case 'move': {
      s.ply = event.ply;
      s.shared.clear();
      beat(s, 'move', event.pieceId, event.from, event.to);
      say(
        s,
        'battle',
        event.pieceId,
        `${event.san} · ${event.from} → ${event.to}`,
      );
      return;
    }
    case 'capture': {
      s.ply = event.ply;
      fall(s, event.victimId, 'captured');
      beat(
        s,
        'capture',
        event.attackerId,
        event.from,
        event.square,
        event.victimId,
      );
      say(
        s,
        'battle',
        event.attackerId,
        `${nameFor(s, event.attackerId)} takes ${nameFor(s, event.victimId)} on ${event.square}.`,
        isOwn(s, event.attackerId) ? 'good' : 'bad',
        'Field',
      );
      return;
    }
    case 'mood':
      if (!isOwn(s, event.pieceId)) return;
      say(
        s,
        'counsel',
        event.pieceId,
        capitalise(event.cause),
        MOOD_TONE[event.mood],
      );
      return;
    case 'knowledge':
      if (isOwn(s, event.pieceId)) {
        say(s, 'counsel', event.pieceId, capitalise(event.cause));
      }
      return;
    case 'loyalty':
      if (isOwn(s, event.pieceId)) {
        say(
          s,
          'counsel',
          event.pieceId,
          capitalise(event.cause),
          LOYALTY_TONE[event.band],
        );
      }
      return;
    case 'mutiny':
      foldMutiny(s, event);
      return;
    case 'quip':
      foldQuip(s, event.pieceId, event.quipId);
      return;
    case 'promote': {
      const square = s.pieces.get(event.pieceId)?.square ?? 'e8';
      beat(s, 'promote', event.pieceId, square, square);
      return;
    }
    case 'mourn': {
      const square = s.pieces.get(event.pieceId)?.square ?? 'e1';
      beat(s, 'mourn', event.pieceId, square, square);
      return;
    }
    case 'terminal': {
      const square = s.pieces.get(event.pieceId)?.square ?? 'e1';
      beat(
        s,
        event.outcome === 'victory' ? 'victory' : 'mourn',
        event.pieceId,
        square,
        square,
      );
      return;
    }
    case 'snapshot':
    case 'debrief':
      return;
    default: {
      const never: never = event;
      return never;
    }
  }
}

export function foldArenaFeed(input: {
  readonly events: readonly PresentationEvent[];
  readonly pieces: readonly PresentationPiece[];
  readonly playerSide: Side;
  readonly nameOf: NameLookup;
  readonly manifest: ThemeManifest | null;
}): ArenaFeed {
  const state: FoldState = {
    pieces: new Map(input.pieces.map((piece) => [piece.id, piece])),
    playerSide: input.playerSide,
    nameOf: input.nameOf,
    manifest: input.manifest,
    lines: [],
    fallen: [],
    beats: [],
    shared: new Map(),
    ply: 0,
    index: 0,
  };
  input.events.forEach((event, index) => {
    state.index = index;
    foldEvent(state, event);
  });
  return {
    lines: state.lines,
    fallen: state.fallen,
    beats: state.beats,
    length: input.events.length,
  };
}

/** Interleave local lines (notes, authored dialogue) with the event fold. */
export function mergeChat(
  folded: readonly ChatLine[],
  local: readonly ChatLine[],
): ChatLine[] {
  const out: ChatLine[] = [];
  let next = 0;
  const flush = (limit: number): void => {
    for (let line = local[next]; line && line.after <= limit; ) {
      out.push(line);
      next += 1;
      line = local[next];
    }
  };
  for (const line of folded) {
    flush(line.after);
    out.push(line);
  }
  flush(Number.POSITIVE_INFINITY);
  return out;
}

export const CHAT_HISTORY = 120;

export function visibleChat(
  lines: readonly ChatLine[],
  channels: readonly ChatChannel[],
): ChatLine[] {
  return lines.filter((l) => channels.includes(l.channel)).slice(-CHAT_HISTORY);
}

export function plyStamp(ply: number): string {
  return ply <= 0 ? '—' : `M${String(Math.ceil(ply / 2))}`;
}

export interface OrderOption {
  readonly from: string;
  readonly to: string;
  readonly san: string;
}

export type ComposerResult =
  | { readonly kind: 'empty' }
  | { readonly kind: 'order'; readonly order: OrderOption }
  | { readonly kind: 'rejected'; readonly reason: string }
  | { readonly kind: 'note'; readonly text: string };

const COORD_ORDER = /^([a-h][1-8])\s*[-–>x ]?\s*([a-h][1-8])$/i;

/**
 * Typed text is a private note unless it is an order: coordinates such as
 * `e2e4`, or any notation after `/order`.
 */
export function parseComposer(
  input: string,
  orders: readonly OrderOption[],
): ComposerResult {
  const text = input.trim().slice(0, 280);
  if (text === '') return { kind: 'empty' };
  const command = /^\/(order|move)\b\s*(.*)$/i.exec(text);
  const body = command === null ? text : (command[2] ?? '').trim();
  const coords = COORD_ORDER.exec(body);
  if (command === null && coords === null) return { kind: 'note', text };
  if (orders.length === 0) {
    return { kind: 'rejected', reason: 'No orders can be given right now.' };
  }
  const strip = (san: string): string => san.replace(/[+#]/g, '');
  const from = coords?.[1]?.toLowerCase();
  const to = coords?.[2]?.toLowerCase();
  const sameSquares = orders.filter((o) => o.from === from && o.to === to);
  const order =
    coords === null
      ? orders.find((o) => strip(o.san) === strip(body))
      : (sameSquares.find((o) => o.san.includes('=Q')) ?? sameSquares[0]);
  return order === undefined
    ? { kind: 'rejected', reason: `"${body}" is not a legal order.` }
    : { kind: 'order', order };
}

/* ---------- Status ---------- */

export interface BandShare {
  readonly label: string;
  readonly count: number;
  readonly tone: Tone;
}

export interface ArmyStatus {
  readonly standing: number;
  readonly enemyStanding: number;
  readonly trust: readonly BandShare[];
  readonly morale: readonly BandShare[];
  readonly temper: string;
}

function shares<T extends string>(
  values: readonly T[],
  bands: readonly (readonly [T, Tone])[],
): BandShare[] {
  return bands.map(([label, tone]) => ({
    label,
    tone,
    count: values.filter((v) => v === label).length,
  }));
}

function temperOf(roster: readonly ObservationPiece[]): string {
  if (roster.length === 0) return 'No one remains';
  const hostile = roster.filter((p) => p.trust === 'hostile').length;
  const loyal = roster.filter((p) => p.trust === 'loyal').length;
  if (hostile * 2 >= roster.length) return 'The ranks are turning';
  if (hostile > 0) return 'Unrest in the ranks';
  if (loyal * 2 >= roster.length) return 'The ranks stand with you';
  return 'The ranks are watching you';
}

export function armyStatus(
  roster: readonly ObservationPiece[],
  pieces: readonly PresentationPiece[],
  playerSide: Side,
): ArmyStatus {
  const live = pieces.filter((p) => p.onBoard);
  const standing = live.filter((p) => p.side === playerSide).length;
  return {
    standing,
    enemyStanding: live.length - standing,
    trust: shares(
      roster.map((p) => p.trust),
      [
        ['loyal', 'good'],
        ['wary', 'warn'],
        ['hostile', 'bad'],
      ],
    ),
    morale: shares(
      roster.map((p) => p.morale),
      [
        ['strong', 'good'],
        ['steady', 'neutral'],
        ['low', 'bad'],
      ],
    ),
    temper: temperOf(roster),
  };
}

const ROLE_ORDER: readonly PieceRoleName[] = [
  'King',
  'Queen',
  'Rook',
  'Bishop',
  'Knight',
  'Pawn',
];

export function sortRoster(
  pieces: readonly PresentationPiece[],
  playerSide: Side,
): PresentationPiece[] {
  return pieces
    .filter((p) => p.onBoard && p.side === playerSide)
    .sort(
      (a, b) =>
        ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) ||
        a.square.localeCompare(b.square),
    );
}

export function bandLevel(word: string): { level: number; tone: Tone } {
  switch (word) {
    case 'loyal':
    case 'strong':
    case 'clear':
      return { level: 3, tone: 'good' };
    case 'hostile':
    case 'low':
    case 'wounded':
      return { level: 1, tone: 'bad' };
    case 'steady':
      return { level: 2, tone: 'neutral' };
    default:
      return { level: 2, tone: 'warn' };
  }
}

export function showMarker(
  mode: MarkerMode,
  observed: ObservationPiece | undefined,
  mood: PieceMood,
  focused: boolean,
): boolean {
  if (observed === undefined || mode === 'off') return false;
  if (mode === 'all' || focused) return true;
  return (
    observed.trust === 'hostile' ||
    observed.morale === 'low' ||
    (mood !== 'idle' && mood !== 'smug')
  );
}

export function notableBonds(
  observed: ObservationPiece,
): ObservationPiece['affinities'] {
  return observed.affinities.filter((a) => a.heat !== 'neutral').slice(0, 4);
}

/* ---------- Prompts ---------- */

export interface PromptAction {
  readonly id: string;
  readonly label: string;
  readonly kind: 'primary' | 'danger' | 'plain';
  readonly run: () => void;
}

export interface ArenaPrompt {
  readonly id: string;
  readonly tone: Tone;
  readonly kicker: string;
  readonly title: string;
  readonly body: string;
  readonly quote: string | null;
  readonly pieceId: string | null;
  readonly facts: readonly { readonly label: string; readonly value: string }[];
  readonly actions: readonly PromptAction[];
  /** Notices may be dismissed or switched off; decisions may not. */
  readonly optional: boolean;
}

export function activePrompt(
  decision: ArenaPrompt | null,
  notice: ArenaPrompt | null,
  notices: boolean,
  dismissed: string | null,
): ArenaPrompt | null {
  if (decision !== null) return decision;
  if (!notices || notice === null || notice.id === dismissed) return null;
  return notice;
}

/** Place a piece's spoken line right after the move it comments on. */
export function spokenAnchor(
  events: readonly PresentationEvent[],
  pieceId: string,
  san: string | null,
): { readonly after: number; readonly ply: number | null } {
  if (san !== null) {
    for (let i = events.length - 1; i >= 0; i -= 1) {
      const event = events[i];
      if (event?.type !== 'move') continue;
      if (event.pieceId !== pieceId || event.san !== san) continue;
      let after = i + 1;
      while (after < events.length && events[after]?.type !== 'move') {
        after += 1;
      }
      return { after, ply: event.ply };
    }
  }
  return { after: events.length, ply: null };
}
