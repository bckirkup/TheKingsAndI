/**
 * Headless Blender pack renderer.
 *
 *   pnpm assets:render -- --world classic_staunton --stage e1 --anchor-only
 *
 * Writes transparent PNGs into assets-src/<world>/ and fails if a frame is opaque.
 */

import { execFile } from 'node:child_process';
import { access } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { renderedFramePaths, renderOutDir } from './blenderRenderPaths';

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

async function assertAlpha(paths: readonly string[]): Promise<void> {
  if (paths.length === 0) {
    throw new Error('Blender reported no rendered frames');
  }
  for (const path of paths) {
    try {
      await access(path);
    } catch {
      throw new Error(`rendered frame missing: ${path}`);
    }
    const { stdout } = await run('magick', [
      'identify',
      '-format',
      '%[opaque] %[fx:mean.a]',
      path,
    ]);
    const [opaque, meanA] = stdout.trim().split(/\s+/);
    if (opaque === 'True' || Number(meanA) > 0.98) {
      throw new Error(`${path}: render is opaque (mean alpha ${meanA})`);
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
  const frames = renderedFramePaths(stdout);
  const expectedDir = resolve(renderOutDir(argv, world, process.cwd(), root));
  for (const frame of frames) {
    const resolved = resolve(frame);
    if (
      resolved !== expectedDir &&
      !resolved.startsWith(`${expectedDir}${sep}`)
    ) {
      throw new Error(
        `rendered frame ${frame} is outside output directory ${expectedDir}`,
      );
    }
  }
  await assertAlpha(frames);
}

const entry = process.argv[1] ?? '';
if (entry.endsWith('render-blender.ts')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
