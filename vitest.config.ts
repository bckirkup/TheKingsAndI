import { defineConfig } from 'vitest/config';

import { WeightSequencer } from './scripts/shardSequencer';
import {
  HEAVY_TEST_FILES,
  sharedTestConfig,
  VITEST_TEST_EXCLUDE,
} from './vitest.shared';

// The fast tier, and the default for `pnpm test`: no campaign-scale files, and
// the campaign-scale cases inside mixed files skip themselves on VITEST_TIER.
// See docs/testing_strategy.md §7.
//
// CI shards set CI_TEST_SHARD so files run longest-first, which is the schedule
// the duration packer assumed. Local runs keep Vitest's default sequencer.
const shardSequence =
  process.env.CI_TEST_SHARD === '1'
    ? { sequencer: WeightSequencer }
    : undefined;

export default defineConfig({
  test: {
    ...sharedTestConfig('fast'),
    exclude: [...VITEST_TEST_EXCLUDE, ...HEAVY_TEST_FILES],
    ...(shardSequence === undefined ? {} : { sequence: shardSequence }),
  },
});
