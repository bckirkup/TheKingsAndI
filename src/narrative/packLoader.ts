import militaryCommendations from './packs/military/commendations.json';
import militaryDialogue from './packs/military/dialogue.json';
import militaryEpilogues from './packs/military/epilogues.json';
import militaryIntros from './packs/military/intros.json';
import militaryNames from './packs/military/names.json';
import militaryNotices from './packs/military/notices.json';
import militaryNounMap from './packs/military/nounMap.json';
import militaryManifest from './packs/military/pack.json';

import medievalCommendations from './packs/medieval/commendations.json';
import medievalDialogue from './packs/medieval/dialogue.json';
import medievalEpilogues from './packs/medieval/epilogues.json';
import medievalIntros from './packs/medieval/intros.json';
import medievalNames from './packs/medieval/names.json';
import medievalNotices from './packs/medieval/notices.json';
import medievalNounMap from './packs/medieval/nounMap.json';
import medievalManifest from './packs/medieval/pack.json';

import corporateCommendations from './packs/corporate/commendations.json';
import corporateDialogue from './packs/corporate/dialogue.json';
import corporateEpilogues from './packs/corporate/epilogues.json';
import corporateIntros from './packs/corporate/intros.json';
import corporateNames from './packs/corporate/names.json';
import corporateNotices from './packs/corporate/notices.json';
import corporateNounMap from './packs/corporate/nounMap.json';
import corporateManifest from './packs/corporate/pack.json';

import classicPuristCommendations from './packs/classic_purist/commendations.json';
import classicPuristDialogue from './packs/classic_purist/dialogue.json';
import classicPuristEpilogues from './packs/classic_purist/epilogues.json';
import classicPuristIntros from './packs/classic_purist/intros.json';
import classicPuristNames from './packs/classic_purist/names.json';
import classicPuristNotices from './packs/classic_purist/notices.json';
import classicPuristNounMap from './packs/classic_purist/nounMap.json';
import classicPuristManifest from './packs/classic_purist/pack.json';

import classicStauntonCommendations from './packs/classic_staunton/commendations.json';
import classicStauntonDialogue from './packs/classic_staunton/dialogue.json';
import classicStauntonEpilogues from './packs/classic_staunton/epilogues.json';
import classicStauntonIntros from './packs/classic_staunton/intros.json';
import classicStauntonNames from './packs/classic_staunton/names.json';
import classicStauntonNotices from './packs/classic_staunton/notices.json';
import classicStauntonNounMap from './packs/classic_staunton/nounMap.json';
import classicStauntonManifest from './packs/classic_staunton/pack.json';

import regimentalCommendations from './packs/regimental_1776/commendations.json';
import regimentalDialogue from './packs/regimental_1776/dialogue.json';
import regimentalEpilogues from './packs/regimental_1776/epilogues.json';
import regimentalIntros from './packs/regimental_1776/intros.json';
import regimentalNames from './packs/regimental_1776/names.json';
import regimentalNotices from './packs/regimental_1776/notices.json';
import regimentalNounMap from './packs/regimental_1776/nounMap.json';
import regimentalManifest from './packs/regimental_1776/pack.json';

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

function assemblePack(
  worldId: NarrativeWorldId,
  files: {
    readonly manifest: PackManifestFile;
    readonly nounMap: NounMapPackFile;
    readonly names: NamesPackFile;
    readonly dialogue: DialoguePackFile;
    readonly intros: IntrosPackFile;
    readonly epilogues: EpiloguesPackFile;
    readonly notices: NoticesPackFile;
    readonly commendations: CommendationsPackFile;
  },
): NarrativePack {
  return {
    worldId,
    packId: files.manifest.packId,
    manifest: files.manifest,
    nounMap: files.nounMap,
    names: files.names,
    dialogue: files.dialogue,
    intros: files.intros,
    epilogues: files.epilogues,
    notices: files.notices,
    commendations: files.commendations,
  };
}

/**
 * Packs that currently ship. A missing pack is not a silent fallback to
 * military.
 */
const SHIPPED_PACKS: Readonly<
  Partial<Record<NarrativeWorldId, NarrativePack>>
> = {
  military: assemblePack('military', {
    manifest: militaryManifest,
    nounMap: militaryNounMap,
    names: militaryNames,
    dialogue: militaryDialogue,
    intros: militaryIntros,
    epilogues: militaryEpilogues,
    notices: militaryNotices,
    commendations: militaryCommendations,
  }),
  medieval: assemblePack('medieval', {
    manifest: medievalManifest,
    nounMap: medievalNounMap,
    names: medievalNames,
    dialogue: medievalDialogue,
    intros: medievalIntros,
    epilogues: medievalEpilogues,
    notices: medievalNotices,
    commendations: medievalCommendations,
  }),
  corporate: assemblePack('corporate', {
    manifest: corporateManifest,
    nounMap: corporateNounMap,
    names: corporateNames,
    dialogue: corporateDialogue,
    intros: corporateIntros,
    epilogues: corporateEpilogues,
    notices: corporateNotices,
    commendations: corporateCommendations,
  }),
  classic_purist: assemblePack('classic_purist', {
    manifest: classicPuristManifest,
    nounMap: classicPuristNounMap,
    names: classicPuristNames,
    dialogue: classicPuristDialogue,
    intros: classicPuristIntros,
    epilogues: classicPuristEpilogues,
    notices: classicPuristNotices,
    commendations: classicPuristCommendations,
  }),
  regimental_1776: assemblePack('regimental_1776', {
    manifest: regimentalManifest,
    nounMap: regimentalNounMap,
    names: regimentalNames,
    dialogue: regimentalDialogue,
    intros: regimentalIntros,
    epilogues: regimentalEpilogues,
    notices: regimentalNotices,
    commendations: regimentalCommendations,
  }),
  classic_staunton: assemblePack('classic_staunton', {
    manifest: classicStauntonManifest,
    nounMap: classicStauntonNounMap,
    names: classicStauntonNames,
    dialogue: classicStauntonDialogue,
    intros: classicStauntonIntros,
    epilogues: classicStauntonEpilogues,
    notices: classicStauntonNotices,
    commendations: classicStauntonCommendations,
  }),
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
