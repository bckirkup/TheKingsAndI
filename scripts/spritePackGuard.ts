/**
 * Guards that keep a partial sprite build from replacing a shipped pack.
 * Theme manifests name the files the board actually loads.
 */

export const SHIP_TILE_WIDTH = 256;
export const SHIP_TILE_HEIGHT = 320;

export function themeShipTile(theme: unknown): {
  readonly width: number;
  readonly height: number;
} {
  if (typeof theme !== 'object' || theme === null) {
    throw new Error('theme manifest is not an object');
  }
  const tile = (theme as { tile?: unknown }).tile;
  if (typeof tile !== 'object' || tile === null) {
    throw new Error('theme manifest has no tile');
  }
  const width = (tile as { width?: unknown }).width;
  const height = (tile as { height?: unknown }).height;
  if (width !== SHIP_TILE_WIDTH || height !== SHIP_TILE_HEIGHT) {
    throw new Error(
      `theme tile must be ${SHIP_TILE_WIDTH}x${SHIP_TILE_HEIGHT}, got ${String(width)}x${String(height)}`,
    );
  }
  return { width: SHIP_TILE_WIDTH, height: SHIP_TILE_HEIGHT };
}

export function themeRequiredSpriteFiles(
  theme: unknown,
  packId: string,
): string[] {
  if (typeof theme !== 'object' || theme === null) {
    throw new Error('theme manifest is not an object');
  }
  const pieces = (theme as { pieces?: unknown }).pieces;
  if (!Array.isArray(pieces)) {
    throw new Error('theme manifest has no pieces');
  }
  const prefix = `/assets/packs/${packId}/`;
  const files = new Set<string>();
  for (const piece of pieces) {
    if (typeof piece !== 'object' || piece === null) {
      throw new Error('theme piece is not an object');
    }
    const moods = (piece as { moods?: unknown }).moods;
    if (typeof moods !== 'object' || moods === null) {
      throw new Error('theme piece has no moods');
    }
    for (const mood of Object.values(moods)) {
      if (typeof mood !== 'object' || mood === null) {
        throw new Error('theme mood is not an object');
      }
      const asset = (mood as { asset?: unknown }).asset;
      if (typeof asset !== 'string' || asset === '') {
        throw new Error('theme mood has no asset path');
      }
      for (const side of ['white', 'black'] as const) {
        const resolved = asset.replaceAll('{side}', side);
        if (!resolved.startsWith(prefix)) {
          throw new Error(`theme asset ${resolved} is not in pack ${packId}`);
        }
        files.add(resolved.slice(prefix.length));
      }
    }
  }
  return [...files].sort();
}

export function missingThemeSprites(
  required: readonly string[],
  produced: readonly string[],
): string[] {
  const have = new Set(produced);
  return required.filter((file) => !have.has(file));
}
