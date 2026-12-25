/**
 * Frozen Blender E2 sprites. Live packs may be replaced; this archive stays.
 */

export const FROZEN_PACK_ID = 'blender-e2-prototype';
export const FROZEN_WORLD_ID = 'regimental_1776';

export function frozenSpriteUrl(
  side: 'w' | 'b',
  role: string,
  mood: string,
): string {
  const color = side === 'w' ? 'white' : 'black';
  return `/assets/archive/${FROZEN_PACK_ID}/${FROZEN_WORLD_ID}/${color}-${role.toLowerCase()}-${mood}.png`;
}
