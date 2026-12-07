import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { HEAVY_TEST_FILES } from '../vitest.shared';

/**
 * Directory names in Vitest's default `exclude`. A test under one of these
 * never reaches `pnpm test`, so it is not a shard either.
 */
const EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  'cypress',
  '.idea',
  '.git',
  '.cache',
  '.output',
  '.temp',
]);

const EXCLUDED_CONFIG =
  /^(?:karma|rollup|webpack|vite|vitest|jest|ava|babel|nyc|cypress|tsup|build|eslint|prettier)\.config\.[^/]+$/;

/**
 * Filename half of `VITEST_TEST_INCLUDE`: `.test` or `.spec`, then an optional
 * `c` or `m`, then `js`/`ts` with an optional `x`. `foo.test.d.ts` does not
 * match. Directory and config exclusions follow `VITEST_TEST_EXCLUDE`.
 */
const TEST_FILE = /^(?:[^/]+\/)*[^/]+\.(?:test|spec)\.(?:[cm])?[jt]sx?$/;

/**
 * Duration-balanced Vitest shards for CI.
 *
 * Vitest's own `--shard` slices a hash order of filenames. That happens to
 * balance today's suite and will not after the next file lands next to
 * `sim.sweep` / `sim.trajectory`. Packing by measured file duration keeps the
 * wall clock on the longest file, which is the floor for file-level shards.
 */

export type ShardTier = 'fast' | 'heavy';

export interface ShardPlan {
  readonly id: string;
  readonly files: readonly string[];
}

export interface ShardTierWeights {
  readonly shardCount: number;
  readonly weights: Readonly<Record<string, number>>;
}

export interface ShardWeightConfig {
  readonly note: string;
  readonly threads: number;
  readonly tiers: {
    readonly fast: ShardTierWeights;
    readonly heavy: ShardTierWeights;
  };
}

export interface CommittedShardPlan {
  readonly fast: readonly ShardPlan[];
  readonly heavy: readonly ShardPlan[];
}

const HEAVY_FILES = new Set<string>(HEAVY_TEST_FILES);

export function isVitestTestPath(relativePath: string): boolean {
  const normalized = relativePath.replaceAll('\\', '/').replace(/^\.\//, '');
  if (normalized.length === 0 || normalized.startsWith('/')) return false;
  const segments = normalized.split('/');
  if (
    segments.some(
      (segment) =>
        segment.length === 0 ||
        segment === '.' ||
        segment === '..' ||
        EXCLUDED_DIRS.has(segment),
    )
  ) {
    return false;
  }
  const base = segments[segments.length - 1];
  if (base === undefined || EXCLUDED_CONFIG.test(base)) return false;
  return TEST_FILE.test(normalized);
}

export function discoverTestFiles(root: string): readonly string[] {
  const found: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(path);
      } else if (entry.isFile()) {
        const rel = relative(root, path).replaceAll('\\', '/');
        if (isVitestTestPath(rel)) found.push(rel);
      }
    }
  };
  walk(root);
  found.sort();
  return found;
}

export function filesForTier(
  files: readonly string[],
  tier: ShardTier,
): readonly string[] {
  if (tier === 'heavy') return files;
  return files.filter((file) => !HEAVY_FILES.has(file));
}

export function loadShardWeights(root: string): ShardWeightConfig {
  const path = join(root, 'scripts', 'test-shard-weights.json');
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!isWeightConfig(parsed)) {
    throw new Error(`Invalid shard weight config: ${path}`);
  }
  return parsed;
}

export function loadCommittedPlan(root: string): CommittedShardPlan {
  const path = join(root, 'scripts', 'test-shards.json');
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!isCommittedPlan(parsed)) {
    throw new Error(`Invalid committed shard plan: ${path}`);
  }
  return parsed;
}

export function weightOf(
  config: ShardWeightConfig,
  tier: ShardTier,
  file: string,
): number {
  const weight = config.tiers[tier].weights[file];
  if (weight === undefined) {
    throw new Error(missingWeightMessage(tier, file));
  }
  return weight;
}

/**
 * Longest-processing-time makespan on `threads` workers. File order is by
 * duration, then path, so the number does not depend on the input order.
 */
export function shardMakespan(
  files: readonly string[],
  weightFor: (file: string) => number,
  threads: number,
): number {
  assertPositiveInteger(threads, 'threads');
  const cores = Array.from({ length: threads }, () => 0);
  for (const file of sortByDuration(files, weightFor)) {
    let index = 0;
    for (let cursor = 1; cursor < cores.length; cursor += 1) {
      const load = cores[cursor];
      const best = cores[index];
      if (load === undefined || best === undefined) continue;
      if (load < best) index = cursor;
    }
    const best = cores[index];
    if (best === undefined) {
      throw new Error('Shard scheduler has no cores.');
    }
    cores[index] = best + weightFor(file);
  }
  return cores.reduce((max, load) => (load > max ? load : max), 0);
}

/**
 * Assign each file to the shard whose makespan grows least. Equal makespans
 * prefer the lighter shard: a lower index alone would stack equal files onto
 * shard 1 until a core is busy, and the next file would then miss the floor.
 */
export function planShards(
  files: readonly string[],
  weightFor: (file: string) => number,
  shardCount: number,
  threads: number,
): readonly ShardPlan[] {
  assertPositiveInteger(shardCount, 'shardCount');
  assertPositiveInteger(threads, 'threads');
  if (files.length < shardCount) {
    throw new Error(
      `Refusing to plan ${shardCount} shards for ${files.length} files.`,
    );
  }
  const shards = Array.from({ length: shardCount }, () => [] as string[]);
  for (const file of sortByDuration(files, weightFor)) {
    let bestIndex = 0;
    let bestKey: readonly [number, number, number] | undefined;
    for (let index = 0; index < shards.length; index += 1) {
      const shard = shards[index];
      if (shard === undefined) continue;
      const next = [...shard, file];
      const key: readonly [number, number, number] = [
        shardMakespan(next, weightFor, threads),
        next.reduce((sum, name) => sum + weightFor(name), 0),
        index,
      ];
      if (bestKey === undefined || compareKey(key, bestKey) < 0) {
        bestKey = key;
        bestIndex = index;
      }
    }
    const chosen = shards[bestIndex];
    if (chosen === undefined) {
      throw new Error('Shard planner lost a shard.');
    }
    chosen.push(file);
  }
  return shards.map((shardFiles, index) => {
    if (shardFiles.length === 0) {
      throw new Error(`Shard ${index + 1} received no files.`);
    }
    return {
      id: String(index + 1),
      files: sortByDuration(shardFiles, weightFor),
    };
  });
}

export function planTier(
  root: string,
  tier: ShardTier,
  config: ShardWeightConfig = loadShardWeights(root),
): readonly ShardPlan[] {
  const files = filesForTier(discoverTestFiles(root), tier);
  const missing = files.filter(
    (file) => config.tiers[tier].weights[file] === undefined,
  );
  if (missing.length > 0) {
    throw new Error(missingWeightMessage(tier, missing.join(', ')));
  }
  return planShards(
    files,
    (file) => weightOf(config, tier, file),
    config.tiers[tier].shardCount,
    config.threads,
  );
}

export function planAllTiers(root: string): CommittedShardPlan {
  const config = loadShardWeights(root);
  return {
    fast: planTier(root, 'fast', config),
    heavy: planTier(root, 'heavy', config),
  };
}

export function testFileKey(moduleId: string): string {
  const normalized = moduleId.replaceAll('\\', '/');
  const marker = '/tests/';
  const index = normalized.lastIndexOf(marker);
  if (index >= 0) return normalized.slice(index + 1);
  return normalized.startsWith('tests/') ? normalized : normalized;
}

export function missingWeightMessage(tier: ShardTier, file: string): string {
  return (
    `No ${tier} duration weight for ${file}. ` +
    'Add an integer number of seconds to scripts/test-shard-weights.json ' +
    `(tiers.${tier}.weights), then run ` +
    '`pnpm exec tsx scripts/planTestShards.ts --write`.'
  );
}

function sortByDuration(
  files: readonly string[],
  weightFor: (file: string) => number,
): readonly string[] {
  return [...files].sort((left, right) => {
    const byWeight = weightFor(right) - weightFor(left);
    if (byWeight !== 0) return byWeight;
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  });
}

function compareKey(
  left: readonly [number, number, number],
  right: readonly [number, number, number],
): number {
  for (let index = 0; index < left.length; index += 1) {
    const a = left[index];
    const b = right[index];
    if (a === undefined || b === undefined) continue;
    if (a !== b) return a - b;
  }
  return 0;
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${label} must be a positive integer.`);
  }
}

function isWeightConfig(value: unknown): value is ShardWeightConfig {
  if (!isRecord(value)) return false;
  if (typeof value.note !== 'string') return false;
  if (typeof value.threads !== 'number') return false;
  if (!isRecord(value.tiers)) return false;
  return isTierWeights(value.tiers.fast) && isTierWeights(value.tiers.heavy);
}

function isTierWeights(value: unknown): value is ShardTierWeights {
  if (!isRecord(value)) return false;
  if (typeof value.shardCount !== 'number') return false;
  if (!isRecord(value.weights)) return false;
  return Object.values(value.weights).every(
    (weight) =>
      typeof weight === 'number' && Number.isSafeInteger(weight) && weight >= 0,
  );
}

function isCommittedPlan(value: unknown): value is CommittedShardPlan {
  if (!isRecord(value)) return false;
  return isShardList(value.fast) && isShardList(value.heavy);
}

function isShardList(value: unknown): value is readonly ShardPlan[] {
  return (
    Array.isArray(value) &&
    value.every(
      (shard) =>
        isRecord(shard) &&
        typeof shard.id === 'string' &&
        Array.isArray(shard.files) &&
        shard.files.every((file) => typeof file === 'string'),
    )
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
