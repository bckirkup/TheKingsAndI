import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { HEAVY_TEST_FILES } from '../vitest.shared';
import { compareByWeight } from '../scripts/shardSequencer';
import {
  discoverTestFiles,
  filesForTier,
  loadCommittedPlan,
  loadShardWeights,
  planAllTiers,
  planShards,
  shardMakespan,
  testFileKey,
  weightOf,
} from '../scripts/testShards';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('CI test shards', () => {
  it('packs equal files across shards so one runner is not the whole floor', () => {
    const files = ['a', 'b', 'c', 'd', 'e'];
    const weightFor = (): number => 100;
    const plan = planShards(files, weightFor, 2, 4);
    const spans = plan.map((shard) => shardMakespan(shard.files, weightFor, 4));
    expect(Math.max(...spans)).toBe(100);
    expect(plan.map((shard) => shard.files.length).sort()).toEqual([2, 3]);
  });

  it('keeps every current test file in exactly one shard of its tier', () => {
    const discovered = discoverTestFiles(root);
    const plan = planAllTiers(root);
    const heavy = new Set<string>(HEAVY_TEST_FILES);

    expect(new Set(plan.fast.flatMap((shard) => shard.files))).toEqual(
      new Set(filesForTier(discovered, 'fast')),
    );
    expect(new Set(plan.heavy.flatMap((shard) => shard.files))).toEqual(
      new Set(discovered),
    );
    for (const shard of [...plan.fast, ...plan.heavy]) {
      expect(shard.files.length).toBeGreaterThan(0);
      expect(new Set(shard.files).size).toBe(shard.files.length);
    }
    for (const file of plan.fast.flatMap((shard) => shard.files)) {
      expect(heavy.has(file)).toBe(false);
    }
  });

  it('reaches the longest-file floor on both tiers', () => {
    const config = loadShardWeights(root);
    const plan = planAllTiers(root);
    for (const tier of ['fast', 'heavy'] as const) {
      const files = plan[tier].flatMap((shard) => shard.files);
      const weightFor = (file: string): number => weightOf(config, tier, file);
      const floor = Math.max(...files.map(weightFor));
      const spans = plan[tier].map((shard) =>
        shardMakespan(shard.files, weightFor, config.threads),
      );
      const singleRunner = shardMakespan(files, weightFor, config.threads);
      expect(Math.max(...spans)).toBeLessThanOrEqual(floor);
      expect(Math.max(...spans)).toBeLessThan(singleRunner);
    }
  });

  it('matches the committed shard plan', () => {
    expect(planAllTiers(root)).toEqual(loadCommittedPlan(root));
  });

  it('orders module ids by the tier weight', () => {
    const config = loadShardWeights(root);
    expect(testFileKey('/repo/tests/ransom.test.ts')).toBe(
      'tests/ransom.test.ts',
    );
    expect(
      compareByWeight(
        config,
        'fast',
        '/repo/tests/core.test.ts',
        '/repo/tests/ransom.test.ts',
      ),
    ).toBeGreaterThan(0);
    const committed = readFileSync(
      join(root, 'scripts', 'test-shards.json'),
      'utf8',
    );
    expect(committed.endsWith('\n')).toBe(true);
  });
});
