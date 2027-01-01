import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { describe, expect, it } from 'vitest';

import {
  clipSequenceKey,
  parseAlphaBBox,
  unionAlphaBoxes,
} from '../scripts/sprite-pipeline';

const run = promisify(execFile);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

async function imageMagickConvert(): Promise<{
  readonly cmd: string;
  readonly prefix: readonly string[];
}> {
  try {
    await run('magick', ['-version']);
    return { cmd: 'magick', prefix: [] };
  } catch {
    await run('convert', ['-version']);
    return { cmd: 'convert', prefix: [] };
  }
}

async function alphaCentroidY(path: string): Promise<number> {
  const { stdout } = await run('python3', [
    '-c',
    [
      'from PIL import Image',
      'import sys',
      'im = Image.open(sys.argv[1]).convert("RGBA")',
      'pix = im.load()',
      'w, h = im.size',
      'total = 0.0',
      'weight = 0.0',
      'for y in range(h):',
      '    for x in range(w):',
      '        a = pix[x, y][3]',
      '        total += y * a',
      '        weight += a',
      'print(0.0 if weight == 0 else total / weight)',
    ].join('\n'),
    path,
  ]);
  return Number(stdout.trim());
}

describe('clip sequence crop', () => {
  it('groups clip frames and leaves mood stills ungrouped', () => {
    expect(clipSequenceKey('white-king-walk-00.png')).toBe('white-king-walk');
    expect(clipSequenceKey('black-pawn-capture_victor-03.png')).toBe(
      'black-pawn-capture_victor',
    );
    expect(clipSequenceKey('white-queen-place-01.png')).toBe(
      'white-queen-place',
    );
    expect(clipSequenceKey('white-king-idle.png')).toBeUndefined();
    expect(clipSequenceKey('white-king-smug.png')).toBeUndefined();
  });

  it('reads ImageMagick alpha boxes and rejects an empty frame', () => {
    expect(parseAlphaBBox('40x50+12+8')).toEqual({
      width: 40,
      height: 50,
      x: 12,
      y: 8,
    });
    expect(() => parseAlphaBBox('0x0+0+0')).toThrow(/empty alpha bbox/);
    expect(() => parseAlphaBBox('nope')).toThrow(/unreadable alpha bbox/);
  });

  it('widens the union as a drop sequence travels farther', () => {
    const canvas = 200;
    const pads = [0, 8, 16];
    const heights = pads.map(
      (extra) =>
        unionAlphaBoxes(
          [
            { width: 20, height: 20, x: 40, y: 20 },
            { width: 20, height: 20, x: 40, y: 20 + extra },
            { width: 20, height: 20, x: 40, y: 20 + extra * 2 },
          ],
          0,
          canvas,
          canvas,
        ).height,
    );
    expect(heights[0]).toBeGreaterThan(0);
    expect(heights[1]).toBeGreaterThan(heights[0] ?? 0);
    expect(heights[2]).toBeGreaterThan(heights[1] ?? 0);
    expect((heights[2] ?? 0) - (heights[0] ?? 0)).toBeGreaterThan(20);
  });

  it('keeps a dropping clip moving down the tile after the 256x320 fit', async () => {
    const root = await mkdtemp(join(tmpdir(), 'clip-crop-'));
    const inputDir = join(root, 'in');
    const outDir = join(root, 'out');
    await mkdir(inputDir, { recursive: true });
    try {
      const drops = [24, 72, 120, 168];
      const magick = await imageMagickConvert();
      for (const [frame, y] of drops.entries()) {
        const name = `white-king-place-${String(frame).padStart(2, '0')}.png`;
        await run(magick.cmd, [
          ...magick.prefix,
          '-size',
          '240x300',
          'xc:none',
          '-fill',
          '#c8a46a',
          '-draw',
          `rectangle 90,${String(y)} 150,${String(y + 48)}`,
          join(inputDir, name),
        ]);
      }
      await run(
        'pnpm',
        [
          'exec',
          'tsx',
          'scripts/sprite-pipeline.ts',
          '--set',
          'classic_purist',
          '--input',
          inputDir,
          '--skip-cutout',
          '--preview',
          '--size',
          '256x320',
          '--out',
          outDir,
        ],
        { cwd: ROOT },
      );
      const centroids: number[] = [];
      for (let frame = 0; frame < drops.length; frame += 1) {
        const file = join(
          outDir,
          `white-king-place-${String(frame).padStart(2, '0')}.png`,
        );
        centroids.push(await alphaCentroidY(file));
      }
      expect(centroids).toHaveLength(4);
      for (let i = 1; i < centroids.length; i += 1) {
        expect(centroids[i] ?? 0).toBeGreaterThan((centroids[i - 1] ?? 0) + 8);
      }
      const span = (centroids[centroids.length - 1] ?? 0) - (centroids[0] ?? 0);
      expect(span).toBeGreaterThan(40);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 60_000);
});
