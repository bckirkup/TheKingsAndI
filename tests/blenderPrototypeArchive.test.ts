import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const ARCHIVE = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'public/assets/archive/blender-e2-prototype',
);

interface FreezeRecord {
  readonly id: string;
  readonly sourceCommit: string;
  readonly worlds: readonly string[];
  readonly fileCount: number;
  readonly files: Readonly<Record<string, string>>;
}

describe('blender E2 prototype freeze', () => {
  it('keeps every archived file at the recorded hash', () => {
    const freeze = JSON.parse(
      readFileSync(join(ARCHIVE, 'FREEZE.json'), 'utf8'),
    ) as FreezeRecord;
    expect(freeze.id).toBe('blender-e2-prototype');
    expect(freeze.sourceCommit).toBe(
      '432bc069c4dba886e555db96a981a29fb1fa491b',
    );
    expect(freeze.worlds).toHaveLength(6);
    expect(Object.keys(freeze.files)).toHaveLength(freeze.fileCount);

    for (const [relative, expected] of Object.entries(freeze.files)) {
      const path = join(ARCHIVE, relative);
      expect(existsSync(path), relative).toBe(true);
      const actual = createHash('sha256')
        .update(readFileSync(path))
        .digest('hex');
      expect(actual, relative).toBe(expected);
    }
  });
});
