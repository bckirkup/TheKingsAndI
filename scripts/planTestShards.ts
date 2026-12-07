import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { planAllTiers } from './testShards';

const root = fileURLToPath(new URL('..', import.meta.url));
const plan = planAllTiers(root);
const serialized = `${JSON.stringify(plan, null, 2)}\n`;

if (process.argv.includes('--write')) {
  writeFileSync(join(root, 'scripts', 'test-shards.json'), serialized);
} else {
  process.stdout.write(serialized);
}
