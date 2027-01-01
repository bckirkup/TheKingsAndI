import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { bootstrapRoster } from '../src/app/careerBootstrap';
import {
  clearInProgressMatch,
  inProgressMatchIsCurrent,
  loadInProgressMatch,
  nextCareerSeed,
  readShellFlag,
  saveInProgressMatch,
  SHELL_SETTING,
  stampSavedAt,
  writeShellFlag,
} from '../src/app/sessionStore';
import { createFakeEnginePort } from '../src/engine/fake';
import { MatchSession } from '../src/orchestration/matchSession';
import {
  CareerRepository,
  getDatabase,
  resetDatabaseForTests,
} from '../src/persistence';

describe('session store', () => {
  let testCounter = 0;

  beforeEach(() => {
    testCounter += 1;
    resetDatabaseForTests(`shell-${testCounter}`);
  });

  afterEach(async () => {
    await getDatabase().delete();
  });

  it('round-trips intro flags, save stamps, and career seeds', async () => {
    const repo = new CareerRepository();
    await repo.init();
    expect(await readShellFlag(repo, SHELL_SETTING.introSeen)).toBe(false);
    await writeShellFlag(repo, SHELL_SETTING.introSeen, true);
    expect(await readShellFlag(repo, SHELL_SETTING.introSeen)).toBe(true);
    const stamp = await stampSavedAt(repo);
    expect(stamp.length).toBeGreaterThan(10);
    expect(await nextCareerSeed(repo)).toBe(43);
    expect(await nextCareerSeed(repo)).toBe(44);
  });

  it('persists and clears an in-progress match without exposing it as a finished record', async () => {
    const repo = new CareerRepository();
    await repo.init();
    const { roster, identities } = bootstrapRoster(42);
    const created = await repo.createCareer({
      seed: 42,
      roster,
      identities,
      targetMatches: 5,
    });
    const session = new MatchSession({
      seed: 42,
      engine: createFakeEnginePort(),
      journal: { match: 1 },
    });
    await session.submitPlayerIntent({ from: 'e2', to: 'e4' });
    await saveInProgressMatch(repo, {
      version: 1,
      careerId: created.career.id,
      actId: created.act.id,
      campaignId: created.campaign.id,
      matchIndex: 1,
      seed: 42,
      opponentArchetype: created.act.opponentArchetype,
      roster: created.roster,
      initialLineup: created.roster.filter(
        (piece) => piece.status === 'ACTIVE',
      ),
      identities,
      matches: [],
      rosterPreamble: [],
      checkpoint: session.checkpoint(),
      localChat: [
        {
          id: 'l0',
          channel: 'notes',
          speaker: 'Commander',
          text: 'Hold the centre.',
          ply: 1,
          tone: 'neutral',
          pieceId: null,
          after: 0,
        },
      ],
    });
    const loaded = await loadInProgressMatch(repo);
    expect(loaded?.checkpoint.board.fen).toBe(session.snapshot().board.fen());
    expect(loaded?.localChat?.[0]?.text).toBe('Hold the centre.');
    expect(await repo.listMatches(created.campaign.id)).toHaveLength(0);
    await clearInProgressMatch(repo);
    expect(await loadInProgressMatch(repo)).toBeNull();
  });

  it('treats a save as stale once that match is already recorded', async () => {
    const repo = new CareerRepository();
    await repo.init();
    const { roster, identities } = bootstrapRoster(42);
    const created = await repo.createCareer({
      seed: 42,
      roster,
      identities,
      targetMatches: 5,
    });
    const session = new MatchSession({
      seed: 42,
      engine: createFakeEnginePort(),
      journal: { match: 1 },
    });
    await session.submitPlayerIntent({ from: 'e2', to: 'e4' });
    const record = {
      version: 1 as const,
      careerId: created.career.id,
      actId: created.act.id,
      campaignId: created.campaign.id,
      matchIndex: 1,
      seed: 42,
      opponentArchetype: created.act.opponentArchetype,
      roster: created.roster,
      initialLineup: created.roster.filter(
        (piece) => piece.status === 'ACTIVE',
      ),
      identities,
      matches: [],
      rosterPreamble: [],
      checkpoint: session.checkpoint(),
    };
    expect(
      inProgressMatchIsCurrent(record, {
        careerId: created.career.id,
        actId: created.act.id,
        campaignId: created.campaign.id,
        matchCount: 0,
      }),
    ).toBe(true);
    await repo.recordMatch({
      campaignId: created.campaign.id,
      actId: created.act.id,
      matchIndex: 1,
      seed: 42,
      rosterSnapshot: created.roster,
      rosterEnd: created.roster,
      events: [],
      result: 'DRAW',
    });
    expect(
      inProgressMatchIsCurrent(record, {
        careerId: created.career.id,
        actId: created.act.id,
        campaignId: created.campaign.id,
        matchCount: 1,
      }),
    ).toBe(false);
  });
});
