import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  missingThemeSprites,
  SHIP_TILE_HEIGHT,
  SHIP_TILE_WIDTH,
  themeRequiredSpriteFiles,
  themeShipTile,
} from '../scripts/spritePackGuard';
import { THEME_SET_IDS } from '../src/ui/themeSlice/contract';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function themeWithMoods(
  packId: string,
  roles: readonly string[],
  moods: readonly string[],
): unknown {
  return {
    pieces: roles.map((role) => ({
      moods: Object.fromEntries(
        moods.map((mood) => [
          mood,
          {
            asset: `/assets/packs/${packId}/{side}-${role.toLowerCase()}-${mood}.png`,
          },
        ]),
      ),
    })),
  };
}

describe('theme sprite coverage', () => {
  it('requires both sides of every mood the theme names', () => {
    const files = themeRequiredSpriteFiles(
      themeWithMoods('classic_staunton', ['King'], ['idle']),
      'classic_staunton',
    );
    expect(files).toEqual(['black-king-idle.png', 'white-king-idle.png']);
  });

  it('grows the required set as the theme names more moods', () => {
    const moodSets = [
      ['idle'],
      ['idle', 'smug'],
      ['idle', 'smug', 'panicked', 'defiant', 'mutinous'],
    ] as const;
    const counts = moodSets.map(
      (moods) =>
        themeRequiredSpriteFiles(
          themeWithMoods('military', ['King', 'Pawn'], moods),
          'military',
        ).length,
    );
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    const idleOnly = counts[0];
    const twoMoods = counts[1];
    const fiveMoods = counts[2];
    if (
      idleOnly === undefined ||
      twoMoods === undefined ||
      fiveMoods === undefined
    ) {
      throw new Error('mood sweep did not produce three counts');
    }
    expect(fiveMoods - idleOnly).toBeGreaterThan(twoMoods - idleOnly);
  });

  it('reports every theme file a partial build omitted', () => {
    const required = themeRequiredSpriteFiles(
      themeWithMoods('medieval', ['King', 'Queen'], ['idle', 'smug']),
      'medieval',
    );
    const produced = ['white-king-idle.png'];
    const missing = missingThemeSprites(required, produced);
    expect(missing).toHaveLength(required.length - 1);
    expect(missing).not.toContain('white-king-idle.png');
    expect(missingThemeSprites(required, required)).toEqual([]);
  });

  it('rejects a theme asset that points outside the pack', () => {
    expect(() =>
      themeRequiredSpriteFiles(
        {
          pieces: [
            {
              moods: {
                idle: { asset: '/assets/packs/other/white-king-idle.png' },
              },
            },
          ],
        },
        'classic_staunton',
      ),
    ).toThrow(/not in pack classic_staunton/);
  });

  it('finds every shipped pack complete against its theme', () => {
    for (const setId of THEME_SET_IDS) {
      const theme = JSON.parse(
        readFileSync(
          join(ROOT, 'public', 'assets', 'themes', setId, 'manifest.json'),
          'utf8',
        ),
      ) as unknown;
      const required = themeRequiredSpriteFiles(theme, setId);
      expect(required.length).toBe(60);
      const onDisk = readdirSync(
        join(ROOT, 'public', 'assets', 'packs', setId),
      );
      expect(missingThemeSprites(required, onDisk)).toEqual([]);
    }
  });

  it('reads the 256x320 ship tile from every theme', () => {
    expect(SHIP_TILE_WIDTH).toBe(256);
    expect(SHIP_TILE_HEIGHT).toBe(320);
    expect(SHIP_TILE_HEIGHT).toBeGreaterThan(SHIP_TILE_WIDTH);
    for (const setId of THEME_SET_IDS) {
      const theme = JSON.parse(
        readFileSync(
          join(ROOT, 'public', 'assets', 'themes', setId, 'manifest.json'),
          'utf8',
        ),
      ) as unknown;
      expect(themeShipTile(theme)).toEqual({
        width: SHIP_TILE_WIDTH,
        height: SHIP_TILE_HEIGHT,
      });
    }
  });

  it('rejects a theme tile that is not the ship size', () => {
    expect(() => themeShipTile({ tile: { width: 128, height: 160 } })).toThrow(
      /256x320/,
    );
    expect(() => themeShipTile({ tile: { width: 256, height: 256 } })).toThrow(
      /256x320/,
    );
    expect(() => themeShipTile({})).toThrow(/no tile/);
  });
});
