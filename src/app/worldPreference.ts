import {
  DEFAULT_WORLD_ID,
  isNarrativeWorldId,
  type NarrativeWorldId,
} from '../narrative/packLoader';

/** Same localStorage pattern as classic/arena view (`kings.match.view`). */
export const WORLD_PREFERENCE_KEY = 'kings.world.id';

export function loadWorldChoice(): NarrativeWorldId {
  try {
    const stored = window.localStorage.getItem(WORLD_PREFERENCE_KEY);
    if (stored !== null && isNarrativeWorldId(stored)) {
      return stored;
    }
    return DEFAULT_WORLD_ID;
  } catch {
    return DEFAULT_WORLD_ID;
  }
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
