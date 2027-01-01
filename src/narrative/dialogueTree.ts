import type { PieceRole } from '../psychology';

import {
  DEFAULT_WORLD_ID,
  loadNarrativePack,
  type DialoguePackFile,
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

function expandForRoles(stems: readonly string[]): readonly string[] {
  const lines: string[] = [];
  for (const role of ROLES) {
    for (const stem of stems) {
      lines.push(stem.replaceAll('{role}', role));
    }
  }
  return lines;
}

function expandSituations(
  situations: DialoguePackFile['situations'],
): Record<SituationKey, readonly string[]> {
  const expanded = {} as Record<SituationKey, readonly string[]>;
  for (const key of Object.keys(situations) as SituationKey[]) {
    expanded[key] = expandForRoles(situations[key]);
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
  const expanded = expandSituations(pack.dialogue.situations);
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
