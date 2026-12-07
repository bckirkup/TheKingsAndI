import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { format } from 'prettier';

import { planAllTiers } from './testShards';

const root = fileURLToPath(new URL('..', import.meta.url));
const plan = planAllTiers(root);
// Prettier collapses a one-file shard onto one line. JSON.stringify does not,
// and `pnpm lint` checks this file.
const serialized = await format(JSON.stringify(plan), { parser: 'json' });

if (process.argv.includes('--write')) {
  writeFileSync(join(root, 'scripts', 'test-shards.json'), serialized);
} else {
  process.stdout.write(serialized);
}
