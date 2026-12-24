/**
 * Headless Blender pack renderer.
 *
 *   pnpm assets:render -- --world classic_staunton --stage e1 --anchor-only
 *
 * Writes transparent PNGs into assets-src/<world>/ and fails if a frame is opaque.
 */

import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));

const BLENDER_CANDIDATES = [
  process.env['BLENDER_BIN'],
  'blender',
  'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe',
  '/usr/bin/blender',
].filter((value): value is string => value !== undefined && value !== '');

function parseWorld(argv: readonly string[]): string {
  const args = argv.filter((arg) => arg !== '--');
  const index = args.indexOf('--world');
  const world = index >= 0 ? args[index + 1] : undefined;
  if (world === undefined || world === '') {
    throw new Error('usage: --world <id> [--stage e1|e2] [--anchor-only]');
  }
  return world;
}

async function resolveBlender(): Promise<string> {
  for (const candidate of BLENDER_CANDIDATES) {
    try {
      await run(candidate, ['--version']);
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }
  throw new Error('Blender not found. Set BLENDER_BIN or install Blender 5.3.');
}

async function assertAlpha(dir: string): Promise<void> {
  const files = (await readdir(dir)).filter((name) => name.endsWith('.png'));
  if (files.length === 0) {
    throw new Error(`no PNG frames in ${dir}`);
  }
  for (const file of files) {
    const path = join(dir, file);
    const { stdout } = await run('magick', [
      'identify',
      '-format',
      '%[opaque] %[fx:mean.a]',
      path,
    ]);
    const [opaque, meanA] = stdout.trim().split(/\s+/);
    if (opaque === 'True' || Number(meanA) > 0.98) {
      throw new Error(`${file}: render is opaque (mean alpha ${meanA})`);
    }
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2).filter((arg) => arg !== '--');
  const world = parseWorld(argv);
  const blender = await resolveBlender();
  const script = join(root, 'tools', 'blender', 'render_pack.py');
  const { stdout, stderr } = await run(
    blender,
    ['-b', '--python-exit-code', '1', '--python', script, '--', ...argv],
    { maxBuffer: 20 * 1024 * 1024 },
  );
  if (stdout.trim() !== '') console.log(stdout.trim());
  if (stderr.trim() !== '') console.error(stderr.trim());
  if (`${stdout}\n${stderr}`.includes('Traceback')) {
    throw new Error('Blender render failed');
  }
  await assertAlpha(join(root, 'assets-src', world));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
