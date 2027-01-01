import type { MatchSessionCheckpoint } from '../orchestration/matchSession';
import type {
  MatchRecord,
  OpponentArchetype,
  PieceIdentityRecord,
  StoredPieceState,
} from '../persistence';
import { CareerRepository } from '../persistence';
import type { MatchEvent } from '../psychology';
import type { ChatLine } from '../ui/arena/model';

export const SHELL_SETTING = {
  introSeen: 'shell.introSeen',
  lastSavedAt: 'shell.lastSavedAt',
  nextCareerSerial: 'shell.nextCareerSerial',
  inProgressMatch: 'shell.inProgressMatch',
} as const;

export interface InProgressMatchRecord {
  readonly version: 1;
  readonly careerId: string;
  readonly actId: string;
  readonly campaignId: string;
  readonly matchIndex: number;
  readonly seed: number;
  readonly opponentArchetype: OpponentArchetype;
  readonly roster: readonly StoredPieceState[];
  readonly initialLineup: readonly StoredPieceState[];
  readonly identities: readonly PieceIdentityRecord[];
  readonly matches: readonly MatchRecord[];
  readonly rosterPreamble: readonly MatchEvent[];
  readonly checkpoint: MatchSessionCheckpoint;
  /** Presentation-only arena chat. Never restored into match state. */
  readonly localChat?: readonly ChatLine[];
}

export async function readShellFlag(
  repo: CareerRepository,
  key: string,
): Promise<boolean> {
  return (await repo.getSetting(key)) === '1';
}

export async function writeShellFlag(
  repo: CareerRepository,
  key: string,
  value: boolean,
): Promise<void> {
  await repo.putSetting(key, value ? '1' : '0');
}

export async function stampSavedAt(repo: CareerRepository): Promise<string> {
  const stamp = new Date().toISOString();
  await repo.putSetting(SHELL_SETTING.lastSavedAt, stamp);
  return stamp;
}

export async function readLastSavedAt(
  repo: CareerRepository,
): Promise<string | null> {
  return (await repo.getSetting(SHELL_SETTING.lastSavedAt)) ?? null;
}

export async function nextCareerSeed(repo: CareerRepository): Promise<number> {
  const raw = await repo.getSetting(SHELL_SETTING.nextCareerSerial);
  const serial = raw === undefined ? 0 : Number.parseInt(raw, 10);
  const next = Number.isInteger(serial) && serial >= 0 ? serial + 1 : 1;
  await repo.putSetting(SHELL_SETTING.nextCareerSerial, String(next));
  return 42 + next;
}

export async function loadInProgressMatch(
  repo: CareerRepository,
): Promise<InProgressMatchRecord | null> {
  const raw = await repo.getSetting(SHELL_SETTING.inProgressMatch);
  if (raw === undefined) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isInProgressMatchRecord(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function saveInProgressMatch(
  repo: CareerRepository,
  record: InProgressMatchRecord,
): Promise<void> {
  await repo.putSetting(SHELL_SETTING.inProgressMatch, JSON.stringify(record));
  await stampSavedAt(repo);
}

export async function clearInProgressMatch(
  repo: CareerRepository,
): Promise<void> {
  await repo.deleteSetting(SHELL_SETTING.inProgressMatch);
}

/** A saved match is resumable only as the next unfinished game of this campaign. */
export function inProgressMatchIsCurrent(
  record: InProgressMatchRecord,
  active: {
    readonly careerId: string;
    readonly actId: string;
    readonly campaignId: string;
    readonly matchCount: number;
  },
): boolean {
  return (
    record.careerId === active.careerId &&
    record.actId === active.actId &&
    record.campaignId === active.campaignId &&
    record.matchIndex === active.matchCount + 1
  );
}

function isInProgressMatchRecord(
  value: unknown,
): value is InProgressMatchRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Partial<InProgressMatchRecord>;
  return (
    record.version === 1 &&
    typeof record.careerId === 'string' &&
    typeof record.actId === 'string' &&
    typeof record.campaignId === 'string' &&
    typeof record.matchIndex === 'number' &&
    typeof record.seed === 'number' &&
    typeof record.opponentArchetype === 'string' &&
    Array.isArray(record.roster) &&
    Array.isArray(record.initialLineup) &&
    Array.isArray(record.identities) &&
    Array.isArray(record.matches) &&
    Array.isArray(record.rosterPreamble) &&
    typeof record.checkpoint === 'object' &&
    record.checkpoint !== null &&
    record.checkpoint.version === 1 &&
    (record.localChat === undefined || Array.isArray(record.localChat))
  );
}
