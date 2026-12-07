import { defineConfig } from 'vitest/config';

import { WeightSequencer } from './scripts/shardSequencer';
import { sharedTestConfig } from './vitest.shared';

// The heavy tier, which nightly owns: every file, with the campaign-scale cases
// enabled. Nightly runs the duration-balanced shards in scripts/test-shards.json.
// A positional filter still narrows workflow_dispatch to one Vitest pattern.
const shardSequence =
  process.env.CI_TEST_SHARD === '1'
    ? { sequencer: WeightSequencer }
    : undefined;

export default defineConfig({
  test: {
    ...sharedTestConfig('heavy'),
    ...(shardSequence === undefined ? {} : { sequence: shardSequence }),
  },
});
