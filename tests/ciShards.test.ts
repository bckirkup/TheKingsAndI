import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { configDefaults } from 'vitest/config';

import {
  HEAVY_TEST_FILES,
  VITEST_TEST_EXCLUDE,
  VITEST_TEST_INCLUDE,
} from '../vitest.shared';
import { compareByWeight } from '../scripts/shardSequencer';
import {
  discoverTestFiles,
  filesForTier,
  isVitestTestPath,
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
  it('uses Vitest include and exclude, including spec and tsx tests', () => {
    expect(configDefaults.include).toEqual([...VITEST_TEST_INCLUDE]);
    expect(configDefaults.exclude).toEqual([...VITEST_TEST_EXCLUDE]);
    for (const path of [
      'tests/rosterRendering.test.tsx',
      'tests/rosterRendering.spec.ts',
      'tests/rosterRendering.spec.mts',
      'src/piece.test.ts',
      'sim/cli.spec.tsx',
    ]) {
      expect(isVitestTestPath(path)).toBe(true);
    }
    expect(isVitestTestPath('tests/readme.ts')).toBe(false);
    expect(isVitestTestPath('tests/foo.test.d.ts')).toBe(false);
    expect(isVitestTestPath('node_modules/pkg/foo.test.ts')).toBe(false);
    expect(isVitestTestPath('dist/foo.test.ts')).toBe(false);
    expect(isVitestTestPath('cypress/component.test.tsx')).toBe(false);
    expect(isVitestTestPath('.git/foo.test.ts')).toBe(false);
    expect(isVitestTestPath('.cache/tmp.test.ts')).toBe(false);
    expect(isVitestTestPath('vitest.config.ts')).toBe(false);
    expect(isVitestTestPath('eslint.config.js')).toBe(false);
  });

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
      const longestShard = Math.max(...spans);
      // Sharding may not beat a single runner when one file is the entire
      // floor (other work fits beside it on the remaining threads).
      expect(longestShard).toBeLessThanOrEqual(floor);
      expect(longestShard).toBeLessThanOrEqual(singleRunner);
      if (singleRunner > floor) {
        expect(longestShard).toBeLessThan(singleRunner);
      }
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
