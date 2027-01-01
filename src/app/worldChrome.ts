import type { PieceRole } from '../psychology';
import {
  THEME_SET_IDS,
  themeDisplayName,
  type ThemeSetId,
} from '../ui/themeSlice/contract';
import type { NarrativePack, NarrativeWorldId } from '../narrative/packLoader';

export function themeIdForWorld(worldId: NarrativeWorldId): ThemeSetId {
  const themeId = THEME_SET_IDS.find((id) => id === worldId);
  if (themeId === undefined) {
    throw new Error(`Unknown narrative world id "${worldId}".`);
  }
  return themeId;
}

export function worldSetName(worldId: NarrativeWorldId): string {
  return themeDisplayName(themeIdForWorld(worldId));
}

export function roleNoun(pack: NarrativePack, role: PieceRole): string {
  return pack.nounMap.roles[role].noun;
}

export function worldChromeLine(pack: NarrativePack): string {
  return `${worldSetName(pack.worldId)} · ${pack.nounMap.leader.title} · ${pack.nounMap.roster.collective}`;
}
