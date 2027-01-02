import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  scanTraitLeakage,
  type TraitLeakageFinding,
} from '../src/narrative/traitLeakage';

const root = join(fileURLToPath(new URL('..', import.meta.url)));
const PACK_FILES = [
  'dialogue.json',
  'intros.json',
  'epilogues.json',
  'notices.json',
  'commendations.json',
  'names.json',
  'nounMap.json',
] as const;
const EXTRA_SOURCES = [
  'src/narrative/packs/military/scene.json',
  'src/narrative/packs/military/help.json',
  'src/narrative/packs/military/introSequence.json',
  'src/narrative/audit.ts',
  'src/persistence/certificate.ts',
] as const;

async function packSources(): Promise<readonly string[]> {
  const packsRoot = join(root, 'src/narrative/packs');
  const worlds = (await readdir(packsRoot, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const sources: string[] = [];
  for (const worldId of worlds) {
    for (const file of PACK_FILES) {
      sources.push(`src/narrative/packs/${worldId}/${file}`);
    }
  }
  return sources;
}

async function main(): Promise<void> {
  const findings: TraitLeakageFinding[] = [];
  const sources = [...(await packSources()), ...EXTRA_SOURCES];
  for (const relativePath of sources) {
    const source = await readFile(join(root, relativePath), 'utf8');
    findings.push(...scanTraitLeakage(source, relativePath));
  }
  for (const finding of findings) {
    console.log(
      `degeneracy=${finding.code} ${finding.source}:${finding.line} contains "${finding.phrase}"`,
    );
  }
  if (findings.length > 0) {
    process.exitCode = 1;
    return;
  }
  console.log(
    'Trait leakage check passed: no banned disposition phrases found.',
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
