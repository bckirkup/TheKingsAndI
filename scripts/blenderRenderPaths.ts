/**
 * Resolve where a Blender pack render wrote its frames, and which files
 * belong to this run. Stale PNGs from an earlier stage stay unchecked.
 */

import { isAbsolute, join, resolve } from 'node:path';

export function renderOutDir(
  argv: readonly string[],
  world: string,
  cwd: string,
  root: string,
): string {
  const index = argv.indexOf('--out');
  const raw = index >= 0 ? argv[index + 1] : undefined;
  if (raw !== undefined && raw !== '' && raw !== '--') {
    return isAbsolute(raw) ? raw : resolve(cwd, raw);
  }
  return join(root, 'assets-src', world);
}

export function renderedFramePaths(stdout: string): string[] {
  const paths: string[] = [];
  for (const line of stdout.split(/\r?\n/)) {
    const match = /^rendered (.+)$/.exec(line.trim());
    if (match?.[1] !== undefined && match[1] !== '') {
      paths.push(match[1]);
    }
  }
  return paths;
}
