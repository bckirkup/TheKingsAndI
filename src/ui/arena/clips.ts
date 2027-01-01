/**
 * Select which clip or still a presentation beat should play.
 *
 * Mood stills remain the idle board contract. Reduced motion shows the
 * destination still and skips clip playback.
 */
import {
  CLIP_FRAME_COUNT,
  clipIdsForSet,
  type ClipId,
  type ThemeManifest,
} from '../themeSlice/contract';
import type { ArenaBeat } from './model';

export type ClipChoice =
  | {
      readonly kind: 'still';
      readonly pieceId: string;
    }
  | {
      readonly kind: 'clip';
      readonly pieceId: string;
      readonly clip: ClipId;
    };

export function clipDurationMs(manifest: ThemeManifest | null): number {
  const fps = manifest?.clips?.fps ?? 8;
  const frames = manifest?.clips?.frame_count ?? CLIP_FRAME_COUNT;
  return Math.round((frames / fps) * 1000);
}

export function clipFrameCount(manifest: ThemeManifest | null): number {
  return manifest?.clips?.frame_count ?? CLIP_FRAME_COUNT;
}

export function clipFps(manifest: ThemeManifest | null): number {
  return manifest?.clips?.fps ?? 8;
}

export function manifestHasClips(manifest: ThemeManifest | null): boolean {
  if (manifest?.clips === undefined) return false;
  return clipIdsForSet(manifest.set_id).every(
    (id) => manifest.clips?.ids.includes(id) === true,
  );
}

function still(pieceId: string): ClipChoice {
  return { kind: 'still', pieceId };
}

function clip(pieceId: string, id: ClipId): ClipChoice {
  return { kind: 'clip', pieceId, clip: id };
}

/** Pair a capture beat with victor and victim clips, or stills under reduced motion. */
export function selectBeatClips(
  beat: ArenaBeat,
  reducedMotion: boolean,
  setId?: string,
): readonly ClipChoice[] {
  const purist = setId === 'classic_purist';
  if (beat.kind === 'capture') {
    const victimId = beat.victimId;
    if (reducedMotion) {
      return victimId === undefined
        ? [still(beat.pieceId)]
        : [still(beat.pieceId), still(victimId)];
    }
    const victor = purist ? 'slide' : 'capture_victor';
    const victim = purist ? 'tip' : 'capture_victim';
    return victimId === undefined
      ? [clip(beat.pieceId, victor)]
      : [clip(beat.pieceId, victor), clip(victimId, victim)];
  }
  if (reducedMotion) return [still(beat.pieceId)];
  switch (beat.kind) {
    case 'move':
      return [clip(beat.pieceId, purist ? 'slide' : 'walk')];
    case 'refuse':
      return [clip(beat.pieceId, 'refuse')];
    case 'desert':
      return [clip(beat.pieceId, 'desert')];
    case 'promote':
      return [clip(beat.pieceId, 'promote')];
    case 'victory':
      return [clip(beat.pieceId, 'victory')];
    case 'mourn':
      return [clip(beat.pieceId, 'mourn')];
    case 'shiver':
    case 'back_turn':
      return [still(beat.pieceId)];
    default: {
      const neverBeat: never = beat.kind;
      return neverBeat;
    }
  }
}

export function selectEnterClips(
  pieceIds: readonly string[],
  reducedMotion: boolean,
): readonly ClipChoice[] {
  return pieceIds.map((pieceId) =>
    reducedMotion ? still(pieceId) : clip(pieceId, 'enter'),
  );
}
