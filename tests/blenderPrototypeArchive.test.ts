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

function sha256(bytes: Buffer | string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Git rewrites line endings in text files on checkout, and the freeze was
 * recorded with a mix of LF and CRLF. Accept either uniform form for text;
 * every other byte, and every byte of a binary file, must still match.
 */
function archivedHash(path: string, expected: string): string {
  const bytes = readFileSync(path);
  const raw = sha256(bytes);
  if (raw === expected || !path.endsWith('.json')) return raw;
  const lf = bytes.toString('utf8').replace(/\r\n/g, '\n');
  const forms = [sha256(lf), sha256(lf.replace(/\n/g, '\r\n'))];
  return forms.includes(expected) ? expected : raw;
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
      expect(archivedHash(path, expected), relative).toBe(expected);
    }
  });
});
