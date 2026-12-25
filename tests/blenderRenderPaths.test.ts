import { isAbsolute, join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  renderedFramePaths,
  renderOutDir,
} from '../scripts/blenderRenderPaths';

describe('blender render paths', () => {
  it('defaults to the world staging directory', () => {
    expect(renderOutDir([], 'military', '/work', '/repo')).toBe(
      join('/repo', 'assets-src', 'military'),
    );
  });

  it('honours a relative --out against the caller cwd', () => {
    expect(
      renderOutDir(
        ['--world', 'military', '--out', 'tmp/preview'],
        'military',
        '/work',
        '/repo',
      ),
    ).toBe(resolve('/work', 'tmp/preview'));
  });

  it('keeps an absolute --out unchanged', () => {
    const absolute = resolve('/tmp/military-preview');
    expect(isAbsolute(absolute)).toBe(true);
    expect(
      renderOutDir(
        ['--out', absolute, '--world', 'military'],
        'military',
        '/work',
        '/repo',
      ),
    ).toBe(absolute);
  });

  it('moves the checked directory when --out changes', () => {
    const dirs = ['a', 'b', 'nested/c'].map((out) =>
      renderOutDir(['--out', out], 'corporate', '/cwd', '/repo'),
    );
    expect(new Set(dirs).size).toBe(3);
    expect(dirs[0]).not.toBe(join('/repo', 'assets-src', 'corporate'));
  });

  it('collects only the frames this run printed', () => {
    const stdout = [
      'Blender 5.3.1',
      'rendered /tmp/out/white-king.png',
      'Time: 00:01.20',
      'rendered /tmp/out/black-king.png',
      'rendered ',
    ].join('\n');
    expect(renderedFramePaths(stdout)).toEqual([
      '/tmp/out/white-king.png',
      '/tmp/out/black-king.png',
    ]);
    expect(renderedFramePaths('no frames here')).toEqual([]);
  });
});
