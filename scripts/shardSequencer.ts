import { BaseSequencer, type WorkspaceSpec } from 'vitest/node';

import {
  loadShardWeights,
  testFileKey,
  weightOf,
  type ShardTier,
  type ShardWeightConfig,
} from './testShards';

/**
 * CI-only file order. The default sequencer sorts by cached file size, which
 * does not match duration, so a packed shard can still queue its long files.
 * Longest-first is the schedule `planShards` assumed.
 */
export class WeightSequencer extends BaseSequencer {
  async sort(files: WorkspaceSpec[]): Promise<WorkspaceSpec[]> {
    const config = loadShardWeights(this.ctx.config.root);
    const tier = tierFromEnv(this.ctx.config.env);
    return [...files].sort((left, right) =>
      compareByWeight(config, tier, left.moduleId, right.moduleId),
    );
  }
}

export function compareByWeight(
  config: ShardWeightConfig,
  tier: ShardTier,
  leftModuleId: string,
  rightModuleId: string,
): number {
  const left = testFileKey(leftModuleId);
  const right = testFileKey(rightModuleId);
  const byWeight = weightOf(config, tier, right) - weightOf(config, tier, left);
  if (byWeight !== 0) return byWeight;
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function tierFromEnv(
  env: Partial<Record<string, string>> | undefined,
): ShardTier {
  return env?.VITEST_TIER === 'heavy' ? 'heavy' : 'fast';
}
