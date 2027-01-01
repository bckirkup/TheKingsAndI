import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { scanTraitLeakage } from '../../src/narrative/traitLeakage';
import {
  THEME_SET_IDS,
  parseThemeManifest,
  type PieceRoleName,
  type ThemeManifest,
} from '../../src/ui/themeSlice/contract';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const LOADED = THEME_SET_IDS.map((setId) => {
  const path = join(ROOT, 'public/assets/themes', setId, 'manifest.json');
  const raw = readFileSync(path, 'utf8');
  const parsed: unknown = JSON.parse(raw);
  return { setId, raw, manifest: parseThemeManifest(parsed) };
});

function manifestFor(setId: (typeof THEME_SET_IDS)[number]): ThemeManifest {
  const found = LOADED.find((pack) => pack.setId === setId);
  if (found === undefined) throw new Error(`missing skin ${setId}`);
  return found.manifest;
}

function quipText(
  manifest: ThemeManifest,
  role: PieceRoleName,
  quipId: string,
): string {
  const piece = manifest.pieces.find((candidate) => candidate.role === role);
  const quip = piece?.quips.find((candidate) => candidate.id === quipId);
  if (quip === undefined) {
    throw new Error(`${manifest.set_id} ${role} missing ${quipId}`);
  }
  return quip.text;
}

describe('presentation skins', () => {
  it('reads each contracted set id from its own manifest', () => {
    for (const pack of LOADED) {
      expect(pack.manifest.set_id).toBe(pack.setId);
    }
    expect(LOADED.map((pack) => pack.setId)).toEqual([...THEME_SET_IDS]);
  });

  it('shakes the camp harder than the club and sways them on different clocks', () => {
    const camp = manifestFor('regimental_1776');
    const club = manifestFor('classic_staunton');
    expect(camp.animation_presets.screen_shake.amplitudePx).toBeGreaterThan(
      club.animation_presets.screen_shake.amplitudePx,
    );
    expect(camp.animation_presets.idle_sway.periodMs).not.toBe(
      club.animation_presets.idle_sway.periodMs,
    );
  });

  it('finishes lunge and hitstop inside the studio beat', () => {
    for (const pack of LOADED) {
      const presets = pack.manifest.animation_presets;
      expect(presets.lunge.periodMs + presets.hitstop.periodMs).toBeLessThan(
        560,
      );
    }
  });

  it('does not reuse the king mutiny line across packs or onto the pawn', () => {
    const camp = manifestFor('regimental_1776');
    const club = manifestFor('classic_staunton');
    const campKing = quipText(camp, 'King', 'mutiny_line');
    const clubKing = quipText(club, 'King', 'mutiny_line');
    expect(campKing).not.toBe(clubKing);
    expect(campKing).not.toBe(quipText(camp, 'Pawn', 'mutiny_line'));
    expect(clubKing).not.toBe(quipText(club, 'Pawn', 'mutiny_line'));
  });

  it('keeps the mean quip longer than a clipped stamp', () => {
    for (const pack of LOADED) {
      const texts = pack.manifest.pieces.flatMap((piece) =>
        piece.quips.map((quip) => quip.text),
      );
      const total = texts.reduce((sum, text) => sum + text.length, 0);
      expect(total / texts.length).toBeGreaterThan(40);
    }
  });

  it('gives at least four roles their own speech anchor', () => {
    for (const pack of LOADED) {
      const pairs = new Set(
        pack.manifest.pieces.map(
          (piece) => `${piece.anchor.x},${piece.anchor.y}`,
        ),
      );
      expect(pairs.size).toBeGreaterThanOrEqual(4);
    }
  });

  it('paints the two stages different colors', () => {
    expect(
      manifestFor('regimental_1776').stage.background.toLowerCase(),
    ).not.toBe(manifestFor('classic_staunton').stage.background.toLowerCase());
  });

  it('carries no banned disposition phrase in the raw file', () => {
    for (const pack of LOADED) {
      expect(scanTraitLeakage(pack.raw, `${pack.setId}/manifest.json`)).toEqual(
        [],
      );
    }
  });

  it('names a clip library on every theme manifest', () => {
    for (const pack of LOADED) {
      const clips = pack.manifest.clips;
      expect(clips).toBeDefined();
      expect(clips?.fps).toBe(8);
      expect(clips?.frame_count).toBe(4);
      if (pack.setId === 'classic_purist') {
        expect(clips?.ids).toEqual([
          'enter',
          'place',
          'slide',
          'refuse',
          'tip',
          'promote',
          'desert',
          'victory',
          'mourn',
        ]);
      } else {
        expect(clips?.ids).toEqual([
          'enter',
          'walk',
          'refuse',
          'capture_victor',
          'capture_victim',
          'promote',
          'desert',
          'victory',
          'mourn',
        ]);
      }
    }
  });

  it('points every mood at a processed pack image for both sides', () => {
    for (const pack of LOADED) {
      for (const piece of pack.manifest.pieces) {
        for (const mood of Object.values(piece.moods)) {
          for (const side of ['white', 'black'] as const) {
            const asset = mood.asset.replaceAll('{side}', side);
            expect(asset.startsWith('/assets/packs/')).toBe(true);
            expect(existsSync(join(ROOT, 'public', asset.slice(1)))).toBe(true);
          }
        }
      }
    }
  });
});
