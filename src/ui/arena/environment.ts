import { createSeededRandom } from '../../core/random';
import type { ThemeSetId } from '../themeSlice/contract';
import environments from './environments.json';

export type PropKind =
  | 'pine'
  | 'tent'
  | 'campfire'
  | 'cannon'
  | 'banner'
  | 'crates'
  | 'tower'
  | 'brazier'
  | 'wall'
  | 'sandbags'
  | 'lamp'
  | 'planter'
  | 'column'
  | 'desk'
  | 'shelf';

export interface ArenaEnvironment {
  readonly name: string;
  readonly skyTop: string;
  readonly skyMid: string;
  readonly skyLow: string;
  readonly sun: string;
  readonly ground: string;
  readonly groundAlt: string;
  readonly cliff: string;
  readonly frame: string;
  readonly trim: string;
  readonly light: string;
  readonly dark: string;
  readonly glow: string;
  readonly ally: string;
  readonly enemy: string;
  readonly fog: string;
  readonly backdrop: string;
  readonly props: readonly string[];
  readonly particle: string;
}

export function environmentFor(id: ThemeSetId): ArenaEnvironment {
  return environments[id];
}

/** Half-width of the terrace the board sits on. */
export const TERRACE = 7.6;

export interface PlacedProp {
  readonly kind: PropKind;
  readonly x: number;
  readonly z: number;
  readonly size: number;
  readonly far: boolean;
}

const TALL: ReadonlySet<string> = new Set([
  'pine',
  'tower',
  'column',
  'shelf',
  'lamp',
  'banner',
]);
const LOW: ReadonlySet<string> = new Set([
  'campfire',
  'brazier',
  'crates',
  'sandbags',
  'cannon',
  'planter',
]);

/**
 * Slots around the board. With the camera orbiting between 8° and 52°, the
 * far edges are -z and -x. Tall props stay there so they never hide pieces.
 */
const FAR_SLOTS: readonly (readonly [number, number])[] = [
  [-6.5, -6.5],
  [-1.3, -6.3],
  [3.6, -6.3],
  [-6.3, -1.4],
  [-6.3, 3.3],
  [-3.8, -6.5],
  [1.2, -6.5],
  [5.9, -6.5],
  [-6.5, -3.8],
  [-6.5, 1.0],
  [-6.5, 5.8],
];
const NEAR_SLOTS: readonly (readonly [number, number])[] = [
  [6.5, 6.5],
  [6.5, 1.6],
  [1.4, 6.5],
  [6.5, -2.6],
  [-2.8, 6.5],
];

export function placeProps(env: ArenaEnvironment): PlacedProp[] {
  const random = createSeededRandom(
    env.name.length * 7919 + env.name.charCodeAt(0),
  );
  const kinds = env.props as readonly PropKind[];
  const low = kinds.filter((k) => LOW.has(k));
  const placed: PlacedProp[] = [];
  FAR_SLOTS.forEach(([x, z], i) => {
    const kind = kinds[i % kinds.length];
    if (kind === undefined) return;
    placed.push({
      kind,
      x: x + (random.nextFloat() - 0.5) * 0.3,
      z: z + (random.nextFloat() - 0.5) * 0.3,
      size: (TALL.has(kind) ? 0.85 : 0.95) * (0.85 + random.nextFloat() * 0.3),
      far: true,
    });
  });
  if (low.length > 0) {
    NEAR_SLOTS.forEach(([x, z], i) => {
      const kind = low[i % low.length];
      if (kind !== undefined) {
        placed.push({ kind, x, z, size: 0.75, far: false });
      }
    });
  }
  return placed;
}

export function rgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${String(r)},${String(g)},${String(b)},${String(alpha)})`;
}

/** amount > 0 lightens toward white, < 0 darkens toward black. */
export function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0;
  const t = Math.abs(amount);
  const [r, g, b] = rgb(hex).map((c) => Math.round(c + (target - c) * t));
  return `rgb(${String(r)},${String(g)},${String(b)})`;
}

export interface Mote {
  readonly x: number;
  readonly y: number;
  readonly speed: number;
  readonly phase: number;
  readonly size: number;
}

export function makeMotes(count: number, seed: number): Mote[] {
  const random = createSeededRandom(seed);
  return Array.from({ length: count }, () => ({
    x: random.nextFloat(),
    y: random.nextFloat(),
    speed: 0.4 + random.nextFloat(),
    phase: random.nextFloat() * Math.PI * 2,
    size: 0.6 + random.nextFloat() * 1.8,
  }));
}
