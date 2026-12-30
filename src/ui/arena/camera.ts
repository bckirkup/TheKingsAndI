/**
 * Orthographic (isometric) camera for the arena.
 *
 * World space is measured in squares with the board centre at the origin.
 * +x runs toward the h-file, +z runs toward the viewer (rank 1 for white),
 * and +y is up. Every adjustment is clamped to a narrow band so the player's
 * army always stays on the near side.
 */

export interface ArenaCamera {
  /** Orbit around the board, degrees. */
  readonly yaw: number;
  /** Elevation above the horizon, degrees. */
  readonly pitch: number;
  readonly zoom: number;
  /** Pan as a fraction of the viewport. */
  readonly panX: number;
  readonly panY: number;
}

export type CameraAxis = keyof ArenaCamera;

export interface AxisLimit {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export const CAMERA_LIMITS: Readonly<Record<CameraAxis, AxisLimit>> = {
  yaw: { min: 8, max: 52, step: 6 },
  pitch: { min: 27, max: 50, step: 4 },
  zoom: { min: 0.8, max: 1.6, step: 0.1 },
  panX: { min: -0.12, max: 0.12, step: 0.03 },
  panY: { min: -0.1, max: 0.1, step: 0.03 },
};

export const DEFAULT_CAMERA: ArenaCamera = {
  yaw: 30,
  pitch: 35,
  zoom: 1,
  panX: 0,
  panY: 0,
};

export const CAMERA_PRESETS: readonly {
  readonly id: string;
  readonly label: string;
  readonly camera: ArenaCamera;
}[] = [
  { id: 'arena', label: 'Arena', camera: DEFAULT_CAMERA },
  {
    id: 'tactical',
    label: 'Tactical',
    camera: { ...DEFAULT_CAMERA, yaw: 14, pitch: 48, zoom: 1.15 },
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    camera: { ...DEFAULT_CAMERA, yaw: 42, pitch: 28, zoom: 1.08 },
  },
];

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampCamera(camera: ArenaCamera): ArenaCamera {
  const fit = (axis: CameraAxis): number => {
    const value = camera[axis];
    if (!Number.isFinite(value)) return DEFAULT_CAMERA[axis];
    return clamp(value, CAMERA_LIMITS[axis].min, CAMERA_LIMITS[axis].max);
  };
  return {
    yaw: fit('yaw'),
    pitch: fit('pitch'),
    zoom: fit('zoom'),
    panX: fit('panX'),
    panY: fit('panY'),
  };
}

export function nudgeCamera(
  camera: ArenaCamera,
  delta: Partial<ArenaCamera>,
): ArenaCamera {
  return clampCamera({
    yaw: camera.yaw + (delta.yaw ?? 0),
    pitch: camera.pitch + (delta.pitch ?? 0),
    zoom: camera.zoom + (delta.zoom ?? 0),
    panX: camera.panX + (delta.panX ?? 0),
    panY: camera.panY + (delta.panY ?? 0),
  });
}

/** Ease toward a target. Returns the target itself once close enough. */
export function approachCamera(
  from: ArenaCamera,
  to: ArenaCamera,
  amount: number,
): ArenaCamera {
  const mix = (a: number, b: number): number => a + (b - a) * amount;
  const gap =
    Math.abs(from.yaw - to.yaw) +
    Math.abs(from.pitch - to.pitch) +
    50 * Math.abs(from.zoom - to.zoom) +
    200 * (Math.abs(from.panX - to.panX) + Math.abs(from.panY - to.panY));
  if (gap < 0.05) return to;
  return {
    yaw: mix(from.yaw, to.yaw),
    pitch: mix(from.pitch, to.pitch),
    zoom: mix(from.zoom, to.zoom),
    panX: mix(from.panX, to.panX),
    panY: mix(from.panY, to.panY),
  };
}

export interface Viewport {
  readonly width: number;
  readonly height: number;
  /** Horizontal space reserved for docked windows on each side. */
  readonly insetLeft: number;
  readonly insetRight: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface WorldPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Projection {
  /** Pixels per square. */
  readonly scale: number;
  readonly originX: number;
  readonly originY: number;
  readonly cosYaw: number;
  readonly sinYaw: number;
  readonly cosPitch: number;
  readonly sinPitch: number;
}

const RAD = Math.PI / 180;

export function createProjection(
  camera: ArenaCamera,
  view: Viewport,
): Projection {
  const free = Math.max(240, view.width - view.insetLeft - view.insetRight);
  // Fit the rotated board's width, and about 8 squares of height with pieces.
  const span = 8 * (Math.cos(camera.yaw * RAD) + Math.sin(camera.yaw * RAD));
  const base = Math.min(free / (span + 1.2), view.height / 12.2);
  return {
    scale: Math.max(8, base * camera.zoom),
    originX:
      view.insetLeft +
      (view.width - view.insetLeft - view.insetRight) / 2 +
      camera.panX * view.width,
    originY: view.height * 0.55 + camera.panY * view.height,
    cosYaw: Math.cos(camera.yaw * RAD),
    sinYaw: Math.sin(camera.yaw * RAD),
    cosPitch: Math.cos(camera.pitch * RAD),
    sinPitch: Math.sin(camera.pitch * RAD),
  };
}

export function project(p: Projection, x: number, y: number, z: number): Point {
  const rx = x * p.cosYaw - z * p.sinYaw;
  const rz = x * p.sinYaw + z * p.cosYaw;
  return {
    x: p.originX + rx * p.scale,
    y: p.originY + (rz * p.sinPitch - y * p.cosPitch) * p.scale,
  };
}

/** Larger values are nearer the viewer. */
export function depthOf(p: Projection, x: number, z: number): number {
  return x * p.sinYaw + z * p.cosYaw;
}

/** Inverse of `project` on the ground plane. */
export function unproject(p: Projection, sx: number, sy: number): WorldPoint {
  const rx = (sx - p.originX) / p.scale;
  const rz = (sy - p.originY) / p.scale / p.sinPitch;
  return {
    x: rx * p.cosYaw + rz * p.sinYaw,
    y: 0,
    z: -rx * p.sinYaw + rz * p.cosYaw,
  };
}

const FILES = 'abcdefgh';

export const ALL_SQUARES: readonly string[] = Array.from(
  { length: 64 },
  (_, i) => `${FILES.charAt(i % 8)}${String(Math.floor(i / 8) + 1)}`,
);

export function isLight(square: string): boolean {
  return (FILES.indexOf(square.charAt(0)) + Number(square.charAt(1))) % 2 === 0;
}

export function squareCenter(square: string, side: 'w' | 'b'): WorldPoint {
  const file = FILES.indexOf(square.charAt(0));
  const rank = Number(square.charAt(1)) - 1;
  const flip = side === 'w' ? 1 : -1;
  return { x: (file - 3.5) * flip, y: 0, z: (3.5 - rank) * flip };
}

export function squareAt(x: number, z: number, side: 'w' | 'b'): string | null {
  const flip = side === 'w' ? 1 : -1;
  const file = Math.floor(x * flip + 4);
  const rank = Math.floor(4 - z * flip);
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return `${FILES.charAt(file)}${String(rank + 1)}`;
}

export function squareCorners(
  p: Projection,
  square: string,
  side: 'w' | 'b',
  inset = 0,
): Point[] {
  const c = squareCenter(square, side);
  const h = 0.5 - inset;
  return [
    project(p, c.x - h, 0, c.z - h),
    project(p, c.x + h, 0, c.z - h),
    project(p, c.x + h, 0, c.z + h),
    project(p, c.x - h, 0, c.z + h),
  ];
}

export interface PickTarget {
  readonly square: string;
  readonly x: number;
  readonly y: number;
  readonly depth: number;
  readonly height: number;
}

/**
 * Resolve a pointer position to a square. A lit destination under the
 * pointer wins over the body of a piece standing in front of it, so tall
 * figures never block an order.
 */
export function pickSquare(
  p: Projection,
  side: 'w' | 'b',
  pointer: Point,
  targets: readonly PickTarget[],
  legal: ReadonlySet<string>,
): string | null {
  const ground = unproject(p, pointer.x, pointer.y);
  const under = squareAt(ground.x, ground.z, side);
  if (under !== null && legal.has(under)) return under;
  let best: PickTarget | null = null;
  for (const target of targets) {
    const half = p.scale * 0.3;
    const inside =
      Math.abs(pointer.x - target.x) <= half &&
      pointer.y <= target.y + p.scale * 0.2 &&
      pointer.y >= target.y - target.height * 0.9;
    if (inside && (best === null || target.depth > best.depth)) best = target;
  }
  return best?.square ?? under;
}

/** Lean gently toward a square during a dramatic moment. */
export function leanCamera(
  camera: ArenaCamera,
  square: string,
  side: 'w' | 'b',
  lift = 0,
): ArenaCamera {
  const c = squareCenter(square, side);
  const yaw = camera.yaw * RAD;
  const rx = c.x * Math.cos(yaw) - c.z * Math.sin(yaw);
  const rz = c.x * Math.sin(yaw) + c.z * Math.cos(yaw);
  return nudgeCamera(camera, {
    zoom: lift === 0 ? 0.12 : 0,
    panX: -rx * 0.012,
    panY: lift === 0 ? -rz * 0.01 : lift,
  });
}

/** Keyboard camera control. */
export function cameraForKey(
  camera: ArenaCamera,
  key: string,
): ArenaCamera | null {
  const k = key.toLowerCase();
  const table: Readonly<Record<string, Partial<ArenaCamera>>> = {
    q: { yaw: CAMERA_LIMITS.yaw.step },
    e: { yaw: -CAMERA_LIMITS.yaw.step },
    w: { pitch: CAMERA_LIMITS.pitch.step },
    s: { pitch: -CAMERA_LIMITS.pitch.step },
    '=': { zoom: CAMERA_LIMITS.zoom.step },
    '+': { zoom: CAMERA_LIMITS.zoom.step },
    '-': { zoom: -CAMERA_LIMITS.zoom.step },
  };
  if (k === 'r') return DEFAULT_CAMERA;
  const delta = Object.hasOwn(table, k) ? table[k] : undefined;
  return delta === undefined ? null : nudgeCamera(camera, delta);
}
