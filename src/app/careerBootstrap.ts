import { createSeededRandom } from '../core/random';
import { DEFAULT_WORLD_ID, loadNarrativePack } from '../narrative/packLoader';
import { createFreshPieceState, unitForIndex } from '../orchestration/roster';
import {
  DISPOSITION_SPREAD,
  dispositionForIdentitySeed,
  identityCreationSeed,
  poolRoleCountsForReserveDepth,
  reserveDepthForConfig,
  SQUAD_CONFIG,
} from '../orchestration';
import type { PieceRole } from '../psychology';
import type {
  PieceIdentityRecord,
  StoredPieceState,
} from '../persistence/types';

export function squadNamesFor(
  worldId: string = DEFAULT_WORLD_ID,
): readonly string[] {
  return loadNarrativePack(worldId).names.squadNames;
}

export const SQUAD_NAMES: readonly string[] = squadNamesFor();

function roleOrder(): readonly PieceRole[] {
  return ['Pawn', 'Knight', 'Bishop', 'Rook', 'Queen', 'King'];
}

export function bootstrapRoster(
  seed: number,
  dispositionSpread = DISPOSITION_SPREAD,
  worldId: string = DEFAULT_WORLD_ID,
): {
  readonly roster: StoredPieceState[];
  readonly identities: PieceIdentityRecord[];
} {
  const random = createSeededRandom(seed);
  const randomUnit = random.nextInt(10_000) / 10_000;
  const roster: StoredPieceState[] = [];
  const identities: PieceIdentityRecord[] = [];
  const squadNames = squadNamesFor(worldId);
  let index = 0;
  const roleCounts = poolRoleCountsForReserveDepth(
    reserveDepthForConfig(SQUAD_CONFIG),
  );
  for (const originRole of roleOrder()) {
    const required = originRole === 'King' ? 1 : (roleCounts[originRole] ?? 0);
    for (let memberIndex = 0; memberIndex < required; memberIndex += 1) {
      const id = `w:${originRole}:${String(memberIndex).padStart(2, '0')}`;
      const memberUnit = unitForIndex(randomUnit, index);
      const creationSeed = identityCreationSeed(seed, id);
      const disposition = dispositionForIdentitySeed(
        creationSeed,
        dispositionSpread,
      );
      roster.push({
        ...createFreshPieceState(
          id,
          originRole,
          20,
          memberUnit,
          Math.trunc(memberUnit * 11) - 5,
        ),
        credence: disposition,
        status: 'ACTIVE',
      });
      identities.push({
        id,
        name: squadNames[index] ?? `Squad member ${index + 1}`,
        bornInMatch: 0,
        originRole,
        identityCreationSeed: creationSeed,
        disposition,
        relationshipAccounts: {},
      });
      index += 1;
    }
  }
  return { roster, identities };
}
