import type { PieceRole } from '../psychology';

import {
  DEFAULT_WORLD_ID,
  loadNarrativePack,
  type DialoguePackFile,
  type NounMapPackFile,
} from './packLoader';

export type SituationKey = keyof DialoguePackFile['situations'];

const ROLES: readonly PieceRole[] = [
  'Pawn',
  'Knight',
  'Bishop',
  'Rook',
  'Queen',
  'King',
];

function spokenRole(role: PieceRole, nounMap: NounMapPackFile): string {
  const noun = nounMap.roles[role].noun;
  if (noun.length === 0) return role;
  return noun.charAt(0).toUpperCase() + noun.slice(1);
}

function expandForRoles(
  stems: readonly string[],
  nounMap: NounMapPackFile,
): readonly string[] {
  const lines: string[] = [];
  for (const role of ROLES) {
    const label = spokenRole(role, nounMap);
    for (const stem of stems) {
      lines.push(stem.replaceAll('{role}', label));
    }
  }
  return lines;
}

function expandSituations(
  situations: DialoguePackFile['situations'],
  nounMap: NounMapPackFile,
): Record<SituationKey, readonly string[]> {
  const expanded = {} as Record<SituationKey, readonly string[]>;
  for (const key of Object.keys(situations) as SituationKey[]) {
    expanded[key] = expandForRoles(situations[key], nounMap);
  }
  return expanded;
}

const expandedByWorld = new Map<
  string,
  Record<SituationKey, readonly string[]>
>();

/** Expanded dialogue leaves for a world. Omitted world id → military. */
export function dialogueLinesFor(
  worldId: string = DEFAULT_WORLD_ID,
): Record<SituationKey, readonly string[]> {
  const cached = expandedByWorld.get(worldId);
  if (cached !== undefined) return cached;
  const pack = loadNarrativePack(worldId);
  const expanded = expandSituations(pack.dialogue.situations, pack.nounMap);
  expandedByWorld.set(worldId, expanded);
  return expanded;
}

/** Authored dialogue leaves expanded per role from the default pack (M4.5, ADR 0023). */
export const DIALOGUE_LINES: Record<SituationKey, readonly string[]> =
  dialogueLinesFor();

export function totalDialogueLineCount(
  worldId: string = DEFAULT_WORLD_ID,
): number {
  return Object.values(dialogueLinesFor(worldId)).reduce(
    (sum, lines) => sum + lines.length,
    0,
  );
}

export function allSituationKeys(
  worldId: string = DEFAULT_WORLD_ID,
): readonly SituationKey[] {
  return Object.keys(dialogueLinesFor(worldId)) as SituationKey[];
}
