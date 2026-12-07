import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tier = process.argv[2];
if (tier !== 'fast' && tier !== 'heavy') {
  console.error('usage: node scripts/printShardMatrix.mjs <fast|heavy>');
  process.exit(1);
}

const planPath = join(
  dirname(fileURLToPath(import.meta.url)),
  'test-shards.json',
);
const plan = JSON.parse(readFileSync(planPath, 'utf8'));
const shards = plan[tier];
if (!Array.isArray(shards) || shards.length === 0) {
  console.error(`No ${tier} shards in scripts/test-shards.json`);
  process.exit(1);
}

const seen = new Set();
const matrix = shards.map((shard) => {
  if (
    typeof shard.id !== 'string' ||
    !Array.isArray(shard.files) ||
    shard.files.length === 0
  ) {
    console.error(`Invalid ${tier} shard entry`);
    process.exit(1);
  }
  if (seen.has(shard.id)) {
    console.error(`Duplicate shard id ${shard.id}`);
    process.exit(1);
  }
  seen.add(shard.id);
  for (const file of shard.files) {
    if (typeof file !== 'string' || file.length === 0 || /\s/.test(file)) {
      console.error(`Shard ${shard.id} has an unsafe file path`);
      process.exit(1);
    }
  }
  return { id: shard.id, files: shard.files.join(' ') };
});

const payload = JSON.stringify(matrix);
const output = process.env.GITHUB_OUTPUT;
if (output) {
  appendFileSync(output, `${tier}<<__SHARDS__\n${payload}\n__SHARDS__\n`);
} else {
  process.stdout.write(`${payload}\n`);
}
