import militaryCommendations from './packs/military/commendations.json';
import militaryDialogue from './packs/military/dialogue.json';
import militaryEpilogues from './packs/military/epilogues.json';
import militaryIntros from './packs/military/intros.json';
import militaryNames from './packs/military/names.json';
import militaryNotices from './packs/military/notices.json';
import militaryNounMap from './packs/military/nounMap.json';
import militaryManifest from './packs/military/pack.json';

/**
 * Selectable worlds. Pack directories are named for these ids
 * (`src/narrative/packs/<worldId>/`). D223 ships military, medieval,
 * corporate, and classic_purist; regimental_1776 and classic_staunton are
 * selectable skins that get their own packs rather than borrowing a voice.
 */
export const NARRATIVE_WORLD_IDS = [
  'military',
  'medieval',
  'corporate',
  'classic_purist',
  'regimental_1776',
  'classic_staunton',
] as const;

export type NarrativeWorldId = (typeof NARRATIVE_WORLD_IDS)[number];

/** Old callers with no world argument keep the military pack. */
export const DEFAULT_WORLD_ID: NarrativeWorldId = 'military';

export type DialoguePackFile = typeof militaryDialogue;
export type NounMapPackFile = typeof militaryNounMap;
export type NamesPackFile = typeof militaryNames;
export type IntrosPackFile = typeof militaryIntros;
export type EpiloguesPackFile = typeof militaryEpilogues;
export type NoticesPackFile = typeof militaryNotices;
export type CommendationsPackFile = typeof militaryCommendations;
export type PackManifestFile = typeof militaryManifest;

export interface NarrativePack {
  readonly worldId: NarrativeWorldId;
  readonly packId: string;
  readonly manifest: PackManifestFile;
  readonly nounMap: NounMapPackFile;
  readonly names: NamesPackFile;
  readonly dialogue: DialoguePackFile;
  readonly intros: IntrosPackFile;
  readonly epilogues: EpiloguesPackFile;
  readonly notices: NoticesPackFile;
  readonly commendations: CommendationsPackFile;
}

function assembleMilitaryPack(): NarrativePack {
  return {
    worldId: 'military',
    packId: militaryManifest.packId,
    manifest: militaryManifest,
    nounMap: militaryNounMap,
    names: militaryNames,
    dialogue: militaryDialogue,
    intros: militaryIntros,
    epilogues: militaryEpilogues,
    notices: militaryNotices,
    commendations: militaryCommendations,
  };
}

/**
 * Packs that currently ship. Later slices add directories under
 * `src/narrative/packs/` and register them here; a missing pack is not a
 * silent fallback to military.
 */
const SHIPPED_PACKS: Readonly<
  Partial<Record<NarrativeWorldId, NarrativePack>>
> = {
  military: assembleMilitaryPack(),
};

export function isNarrativeWorldId(value: string): value is NarrativeWorldId {
  return (NARRATIVE_WORLD_IDS as readonly string[]).includes(value);
}

export function shippedPackWorldIds(): readonly NarrativeWorldId[] {
  return NARRATIVE_WORLD_IDS.filter((id) => SHIPPED_PACKS[id] !== undefined);
}

export function packExists(worldId: string): boolean {
  return isNarrativeWorldId(worldId) && SHIPPED_PACKS[worldId] !== undefined;
}

function assertPackContract(
  pack: NarrativePack,
  worldId: NarrativeWorldId,
): void {
  if (pack.packId !== worldId) {
    throw new Error(
      `Narrative pack id "${pack.packId}" does not match world id "${worldId}".`,
    );
  }
  if (pack.dialogue.packId !== worldId) {
    throw new Error(
      `Dialogue pack id "${pack.dialogue.packId}" does not match world id "${worldId}".`,
    );
  }
  const expectedKeys = Object.keys(militaryDialogue.situations).sort();
  const actualKeys = Object.keys(pack.dialogue.situations).sort();
  if (expectedKeys.join('\0') !== actualKeys.join('\0')) {
    throw new Error(
      `Narrative pack "${worldId}" does not cover the shared situation keys.`,
    );
  }
}

/**
 * Load the authored pack for a world. `worldId` omitted → military, so every
 * existing caller keeps the previous voice. Unknown ids and known worlds
 * whose pack has not shipped both fail loudly.
 */
export function loadNarrativePack(
  worldId: string = DEFAULT_WORLD_ID,
): NarrativePack {
  if (!isNarrativeWorldId(worldId)) {
    throw new Error(`Unknown narrative world id "${worldId}".`);
  }
  const pack = SHIPPED_PACKS[worldId];
  if (pack === undefined) {
    throw new Error(`Narrative pack is not shipped for world "${worldId}".`);
  }
  assertPackContract(pack, worldId);
  return pack;
}
