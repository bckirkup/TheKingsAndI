import type { PieceRole, MoveResponseVerdict } from '../psychology';

import { dialogueLinesFor, type SituationKey } from './dialogueTree';
import { DEFAULT_WORLD_ID } from './packLoader';

export type { SituationKey } from './dialogueTree';

export type DesertionGrievance =
  | 'after_override'
  | 'after_casualty'
  | 'despair';

export type CaptureBeat = 'taken' | 'struck';

export interface DialogueCue {
  readonly eventKind:
    | 'refusal'
    | 'override'
    | 'desertion'
    | 'quiet_quit'
    | 'compliant'
    | 'heroic'
    | 'rout'
    | 'dismissal'
    | 'capture'
    | 'promotion'
    | 'victory'
    | 'defeat'
    | 'mourning';
  readonly pieceId: string;
  readonly san: string;
  readonly verdict?: MoveResponseVerdict;
  /**
   * Why this desertion happened, when the orchestrator can tell (ADR 0018:
   * every departure names a cause the player can act on). Absent → mutiny.
   */
  readonly grievance?: DesertionGrievance;
  /**
   * Capture speech: `taken` is the captured soldier, `struck` is the captor.
   * Absent on a capture cue → taken.
   */
  readonly captureBeat?: CaptureBeat;
}

/** The two credence channels at the cue site (ADR 0019), integer 0..100. */
export interface CredenceReading {
  readonly tauAbil: number;
  readonly tauBenev: number;
}

/** Cut points for the spoken credence bands. Presentation only. */
export const CREDENCE_BAND_CONFIG = { low: 34, high: 67 } as const;

export function credenceBand(
  value: number,
  config: {
    readonly low: number;
    readonly high: number;
  } = CREDENCE_BAND_CONFIG,
): 'low' | 'mid' | 'high' {
  if (value < config.low) return 'low';
  if (value < config.high) return 'mid';
  return 'high';
}

export interface NarrationRequest {
  readonly cue: DialogueCue;
  readonly pieceRole: PieceRole;
  readonly trust: number;
  readonly ply: number;
  readonly seed: number;
  /**
   * The piece's two-channel credence, when known. When present, refusals and
   * overrides refine to channel-aware lines (D19); when absent, selection falls
   * back to the single-trust bands, so callers without credence are unaffected.
   */
  readonly credence?: CredenceReading;
}

function trustBand(trust: number): 'low' | 'mid' | 'high' {
  if (trust < 0) return 'low';
  if (trust < 40) return 'mid';
  return 'high';
}

export function situationFor(
  cue: DialogueCue,
  trust: number,
  verdict?: MoveResponseVerdict,
  credence?: CredenceReading,
): SituationKey {
  const abil = credence === undefined ? null : credenceBand(credence.tauAbil);
  const benev = credence === undefined ? null : credenceBand(credence.tauBenev);
  switch (cue.eventKind) {
    case 'refusal':
      if (abil === 'high' && benev === 'low') return 'refusal.able_uncared';
      if (abil === 'low' && benev === 'low') return 'refusal.no_faith';
      return trustBand(trust) === 'low'
        ? 'refusal.low_trust'
        : 'refusal.expendable';
    case 'override':
      if (abil === 'high' && benev === 'low') return 'override.able_uncared';
      return 'override.forced';
    case 'desertion':
      switch (cue.grievance) {
        case 'after_override':
          return 'desertion.after_override';
        case 'after_casualty':
          return 'desertion.after_casualty';
        case 'despair':
          return 'desertion.despair';
        case undefined:
          return 'desertion.mutiny';
      }
      return 'desertion.mutiny';
    case 'quiet_quit':
      return 'quiet_quit.compliance';
    case 'heroic':
      return 'heroic.sacrifice';
    case 'rout':
      return 'rout.cascade';
    case 'dismissal':
      return 'dismissal.censure';
    case 'capture':
      return cue.captureBeat === 'struck' ? 'capture.struck' : 'capture.taken';
    case 'promotion':
      return 'promotion.attained';
    case 'victory':
      return 'victory.close';
    case 'defeat':
      return 'defeat.close';
    case 'mourning':
      return 'mourning.fallen';
    case 'compliant':
      return verdict === 'HEROIC_EXECUTION'
        ? 'heroic.sacrifice'
        : verdict === 'FATALISTIC_COMPLIANCE'
          ? 'compliant.fatalistic'
          : 'compliant.order';
    default: {
      const neverKind: never = cue.eventKind;
      return neverKind;
    }
  }
}

const ROLE_ORDER: readonly PieceRole[] = [
  'Pawn',
  'Knight',
  'Bishop',
  'Rook',
  'Queen',
  'King',
];

/** Expanded banks are role-major: six equal slices, Pawn through King. */
function variantsForRole(
  variants: readonly string[],
  pieceRole: PieceRole,
): readonly string[] {
  if (variants.length === 0 || variants.length % ROLE_ORDER.length !== 0) {
    return variants;
  }
  const perRole = variants.length / ROLE_ORDER.length;
  const index = ROLE_ORDER.indexOf(pieceRole);
  if (index < 0) return variants;
  return variants.slice(index * perRole, (index + 1) * perRole);
}

function pickVariant(
  variants: readonly string[],
  seed: number,
  ply: number,
  pieceRole: PieceRole,
): string {
  // A per-(seed, role) base offset plus the ply, so a situation voiced again
  // this match steps to the next variant rather than risking the same line —
  // consecutive plies never repeat, and a bank is exhausted before it recurs
  // (the "no repetition within a match" rule, narrative-llm skill). Still a pure
  // function of its inputs, so replays reproduce the line byte for byte.
  const roleOffset = pieceRole.charCodeAt(0) * 17;
  const base = Math.abs((seed ^ roleOffset) | 0);
  const index = (base + ply) % variants.length;
  return variants[index] ?? variants[0] ?? '';
}

export function sanitizePieceLabel(label: string): string {
  const trimmed = label.trim().slice(0, 32);
  return [...trimmed]
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');
}

export function lineFor(
  request: NarrationRequest,
  worldId: string = DEFAULT_WORLD_ID,
): string {
  const situation = situationFor(
    request.cue,
    request.trust,
    request.cue.verdict,
    request.credence,
  );
  const variants = variantsForRole(
    dialogueLinesFor(worldId)[situation],
    request.pieceRole,
  );
  const template = pickVariant(
    variants,
    request.seed,
    request.ply,
    request.pieceRole,
  );
  return template.replaceAll('{san}', request.cue.san);
}

export function situationKeyFor(request: NarrationRequest): SituationKey {
  return situationFor(
    request.cue,
    request.trust,
    request.cue.verdict,
    request.credence,
  );
}
