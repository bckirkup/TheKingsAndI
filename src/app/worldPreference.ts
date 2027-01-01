import {
  DEFAULT_WORLD_ID,
  isNarrativeWorldId,
  loadNarrativePack,
  packExists,
  shippedPackWorldIds,
  type NarrativePack,
  type NarrativeWorldId,
} from '../narrative/packLoader';

/** Same localStorage pattern as classic/arena view (`kings.match.view`). */
export const WORLD_PREFERENCE_KEY = 'kings.world.id';

export function loadWorldChoice(): NarrativeWorldId {
  try {
    const stored = window.localStorage.getItem(WORLD_PREFERENCE_KEY);
    if (stored === null) return DEFAULT_WORLD_ID;
    if (!isNarrativeWorldId(stored)) {
      throw new Error(`Unknown narrative world id "${stored}".`);
    }
    return stored;
  } catch (cause) {
    if (
      cause instanceof Error &&
      cause.message.startsWith('Unknown narrative world id')
    ) {
      throw cause;
    }
    return DEFAULT_WORLD_ID;
  }
}

/** Career screens load the saved world pack; unshipped ids fail loudly. */
export function loadCareerPack(): NarrativePack {
  return loadNarrativePack(loadWorldChoice());
}

export function pickerWorldIds(): readonly NarrativeWorldId[] {
  return shippedPackWorldIds();
}

export function worldPackLoads(worldId: string): boolean {
  return packExists(worldId);
}

export function saveWorldChoice(worldId: string): void {
  if (!isNarrativeWorldId(worldId)) {
    throw new Error(`Unknown narrative world id "${worldId}".`);
  }
  try {
    window.localStorage.setItem(WORLD_PREFERENCE_KEY, worldId);
  } catch {
    // Preference is optional.
  }
}
