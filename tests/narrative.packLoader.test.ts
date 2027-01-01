import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  loadWorldChoice,
  saveWorldChoice,
  WORLD_PREFERENCE_KEY,
} from '../src/app/worldPreference';
import { bootstrapRoster } from '../src/app/careerBootstrap';
import { lineFor } from '../src/narrative';
import {
  DEFAULT_WORLD_ID,
  NARRATIVE_WORLD_IDS,
  loadNarrativePack,
  packExists,
  shippedPackWorldIds,
} from '../src/narrative/packLoader';
import { commendationCitation } from '../src/persistence/commendations';
import { epilogueFor } from '../src/orchestration/terminalState';

describe('narrative pack loader', () => {
  it('defaults omitted callers to the military pack', () => {
    const pack = loadNarrativePack();
    expect(DEFAULT_WORLD_ID).toBe('military');
    expect(pack.worldId).toBe('military');
    expect(pack.packId).toBe('military');
    expect(loadNarrativePack('military').packId).toBe(pack.packId);
    expect(
      pack.dialogue.situations['refusal.low_trust']?.length,
    ).toBeGreaterThan(0);
  });

  it('resolves a pack for every world whose pack is shipped', () => {
    const shipped = shippedPackWorldIds();
    expect(shipped.length).toBeGreaterThan(0);
    for (const worldId of NARRATIVE_WORLD_IDS) {
      if (!packExists(worldId)) continue;
      const pack = loadNarrativePack(worldId);
      expect(pack.worldId).toBe(worldId);
      expect(pack.packId).toBe(worldId);
      expect(pack.manifest.packId).toBe(worldId);
      expect(pack.nounMap.packId).toBe(worldId);
      expect(pack.names.packId).toBe(worldId);
      expect(pack.dialogue.packId).toBe(worldId);
      expect(pack.intros.packId).toBe(worldId);
      expect(pack.epilogues.packId).toBe(worldId);
      expect(pack.notices.packId).toBe(worldId);
      expect(pack.commendations.packId).toBe(worldId);
      expect(pack.names.squadNames.length).toBeGreaterThan(0);
      expect(Object.keys(pack.dialogue.situations).length).toBeGreaterThan(0);
    }
    expect(shipped).toContain('military');
  });

  it('fails loudly on an unknown world id', () => {
    expect(() => loadNarrativePack('not-a-world')).toThrow(
      /Unknown narrative world id "not-a-world"/,
    );
  });

  it('fails loudly when a known world has no shipped pack', () => {
    for (const worldId of NARRATIVE_WORLD_IDS) {
      if (packExists(worldId)) continue;
      expect(() => loadNarrativePack(worldId)).toThrow(
        new RegExp(`Narrative pack is not shipped for world "${worldId}"`),
      );
    }
  });

  it('keeps old narration, epilogue, name, and citation callers on military', () => {
    const request = {
      cue: {
        eventKind: 'refusal' as const,
        pieceId: 'w:N:b1',
        san: 'Nf3',
        verdict: 'MORAL_REFUSAL' as const,
      },
      pieceRole: 'Knight' as const,
      trust: -20,
      ply: 4,
      seed: 99,
    };
    expect(lineFor(request)).toBe(lineFor(request, 'military'));
    expect(epilogueFor({ terminal: 'victory' })).toEqual(
      epilogueFor({ terminal: 'victory', worldId: 'military' }),
    );
    expect(bootstrapRoster(7).identities[0]?.name).toBe(
      bootstrapRoster(7, undefined, 'military').identities[0]?.name,
    );
    expect(commendationCitation('honest_sacrifice')).toBe(
      commendationCitation('honest_sacrifice', 'military'),
    );
  });
});

function stubStorage(): Map<string, string> {
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    },
  });
  return store;
}

describe('hub world preference', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to military when nothing is stored', () => {
    stubStorage();
    expect(loadWorldChoice()).toBe('military');
  });

  it('persists the chosen world in localStorage', () => {
    const store = stubStorage();
    saveWorldChoice('medieval');
    expect(store.get(WORLD_PREFERENCE_KEY)).toBe('medieval');
    expect(loadWorldChoice()).toBe('medieval');
  });

  it('fails loudly when saving an unknown world id', () => {
    stubStorage();
    expect(() => saveWorldChoice('not-a-world')).toThrow(
      /Unknown narrative world id "not-a-world"/,
    );
  });
});
