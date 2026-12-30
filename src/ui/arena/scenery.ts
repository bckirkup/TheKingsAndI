/** Canvas painter for the arena diorama. Purely decorative. */
import { createSeededRandom } from '../../core/random';
import {
  ALL_SQUARES,
  depthOf,
  isLight,
  project,
  squareCenter,
  squareCorners,
  type Point,
  type Projection,
} from './camera';
import {
  placeProps,
  rgba,
  shade,
  TERRACE,
  type ArenaEnvironment,
  type Mote,
  type PlacedProp,
} from './environment';

type Ctx = CanvasRenderingContext2D;

interface Scene {
  readonly ctx: Ctx;
  readonly p: Projection;
  readonly env: ArenaEnvironment;
  readonly w: number;
  readonly h: number;
}

const GROUND_Y = -0.45;

function poly(ctx: Ctx, pts: readonly Point[], fill: string | CanvasGradient) {
  ctx.beginPath();
  pts.forEach((pt, i) => {
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function glow(ctx: Ctx, at: Point, r: number, color: string, a: number) {
  const g = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, r);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(at.x - r, at.y - r, r * 2, r * 2);
}

function at(s: Scene, x: number, y: number, z: number): Point {
  return project(s.p, x, y, z);
}

function box(
  s: Scene,
  x: number,
  y: number,
  z: number,
  hw: number,
  height: number,
  hd: number,
  color: string,
) {
  const top = y + height;
  const c = (dx: number, yy: number, dz: number) => at(s, x + dx, yy, z + dz);
  poly(
    s.ctx,
    [c(hw, y, -hd), c(hw, y, hd), c(hw, top, hd), c(hw, top, -hd)],
    shade(color, -0.45),
  );
  poly(
    s.ctx,
    [c(-hw, y, hd), c(hw, y, hd), c(hw, top, hd), c(-hw, top, hd)],
    shade(color, -0.2),
  );
  poly(
    s.ctx,
    [c(-hw, top, -hd), c(hw, top, -hd), c(hw, top, hd), c(-hw, top, hd)],
    color,
  );
}

function cylinder(
  s: Scene,
  x: number,
  y: number,
  z: number,
  r: number,
  height: number,
  color: string,
) {
  const { ctx, p } = s;
  const b = at(s, x, y, z);
  const t = at(s, x, y + height, z);
  const rx = r * p.scale;
  const ry = rx * p.sinPitch;
  const g = ctx.createLinearGradient(b.x - rx, 0, b.x + rx, 0);
  g.addColorStop(0, shade(color, 0.12));
  g.addColorStop(0.5, shade(color, -0.15));
  g.addColorStop(1, shade(color, -0.55));
  ctx.beginPath();
  ctx.ellipse(b.x, b.y, rx, ry, 0, 0, Math.PI);
  ctx.lineTo(t.x - rx, t.y);
  ctx.lineTo(t.x + rx, t.y);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(t.x, t.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = shade(color, 0.1);
  ctx.fill();
}

function cone(
  s: Scene,
  x: number,
  y: number,
  z: number,
  r: number,
  height: number,
  color: string,
) {
  const { ctx, p } = s;
  const b = at(s, x, y, z);
  const t = at(s, x, y + height, z);
  const rx = r * p.scale;
  const g = ctx.createLinearGradient(b.x - rx, 0, b.x + rx, 0);
  g.addColorStop(0, shade(color, 0.15));
  g.addColorStop(0.55, color);
  g.addColorStop(1, shade(color, -0.55));
  ctx.beginPath();
  ctx.moveTo(t.x, t.y);
  ctx.lineTo(b.x + rx, b.y);
  ctx.ellipse(b.x, b.y, rx, rx * p.sinPitch, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
}

function blob(
  s: Scene,
  x: number,
  y: number,
  z: number,
  r: number,
  color: string,
) {
  const c = at(s, x, y, z);
  const rr = r * s.p.scale;
  const g = s.ctx.createRadialGradient(
    c.x - rr * 0.4,
    c.y - rr * 0.4,
    1,
    c.x,
    c.y,
    rr,
  );
  g.addColorStop(0, shade(color, 0.2));
  g.addColorStop(1, shade(color, -0.5));
  s.ctx.beginPath();
  s.ctx.arc(c.x, c.y, rr, 0, Math.PI * 2);
  s.ctx.fillStyle = g;
  s.ctx.fill();
}

function flame(s: Scene, x: number, y: number, z: number, k: number) {
  const c = at(s, x, y, z);
  const r = 0.2 * k * s.p.scale;
  s.ctx.beginPath();
  s.ctx.moveTo(c.x, c.y - r * 2.2);
  s.ctx.quadraticCurveTo(c.x + r * 1.4, c.y, c.x, c.y + r * 0.4);
  s.ctx.quadraticCurveTo(c.x - r * 1.4, c.y, c.x, c.y - r * 2.2);
  s.ctx.fillStyle = s.env.glow;
  s.ctx.fill();
  s.ctx.beginPath();
  s.ctx.arc(c.x, c.y - r * 0.2, r * 0.45, 0, Math.PI * 2);
  s.ctx.fillStyle = '#fff1c0';
  s.ctx.fill();
}

/** Height of the light source a prop carries, or null. */
function lightHeight(prop: PlacedProp): number | null {
  switch (prop.kind) {
    case 'campfire':
      return 0.3 * prop.size;
    case 'brazier':
      return 1.15 * prop.size;
    case 'lamp':
      return 2.6 * prop.size;
    default:
      return null;
  }
}

type Painter = (s: Scene, x: number, z: number, k: number) => void;

const PAINTERS: Readonly<Record<PlacedProp['kind'], Painter>> = {
  pine: (s, x, z, k) => {
    cylinder(s, x, GROUND_Y, z, 0.16 * k, 0.8 * k, '#4a3222');
    cone(s, x, GROUND_Y + 0.6 * k, z, 0.95 * k, 1.6 * k, '#2c4a36');
    cone(s, x, GROUND_Y + 1.5 * k, z, 0.75 * k, 1.4 * k, '#33553c');
    cone(s, x, GROUND_Y + 2.3 * k, z, 0.5 * k, 1.2 * k, '#3c6044');
  },
  tent: (s, x, z, k) => {
    const w = 0.9 * k;
    const d = 0.8 * k;
    const y = GROUND_Y;
    const r1 = at(s, x - w, y + 1.4 * k, z);
    const r2 = at(s, x + w, y + 1.4 * k, z);
    poly(
      s.ctx,
      [at(s, x - w, y, z + d), at(s, x + w, y, z + d), r2, r1],
      '#a89a7c',
    );
    poly(
      s.ctx,
      [at(s, x + w, y, z + d), at(s, x + w, y, z - d), r2],
      '#6e624c',
    );
    poly(
      s.ctx,
      [
        at(s, x + w, y, z + d * 0.4),
        at(s, x + w, y, z - d * 0.4),
        at(s, x + w, y + 0.9 * k, z),
      ],
      '#2a2018',
    );
  },
  campfire: (s, x, z, k) => {
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      blob(
        s,
        x + Math.cos(a) * 0.45 * k,
        GROUND_Y + 0.08,
        z + Math.sin(a) * 0.45 * k,
        0.14 * k,
        '#6a645c',
      );
    }
    box(s, x, GROUND_Y, z, 0.35 * k, 0.14, 0.08, '#4a2c18');
    flame(s, x, GROUND_Y + 0.15, z, k * 1.3);
  },
  cannon: (s, x, z, k) => {
    box(s, x, GROUND_Y + 0.2 * k, z, 0.5 * k, 0.3 * k, 0.25 * k, '#6a4a2c');
    box(
      s,
      x + 0.2 * k,
      GROUND_Y + 0.5 * k,
      z,
      0.7 * k,
      0.26 * k,
      0.14 * k,
      '#8a7040',
    );
    blob(s, x, GROUND_Y + 0.38 * k, z + 0.32 * k, 0.38 * k, '#5a3a20');
    blob(s, x, GROUND_Y + 0.38 * k, z + 0.4 * k, 0.12 * k, '#2a2018');
  },
  banner: (s, x, z, k) => {
    cylinder(s, x, GROUND_Y, z, 0.06, 3.2 * k, '#5a4630');
    const color = z < -4 ? s.env.enemy : s.env.ally;
    const top = GROUND_Y + 3.1 * k;
    poly(
      s.ctx,
      [
        at(s, x, top, z),
        at(s, x + 1.1 * k, top - 0.1, z),
        at(s, x + 0.85 * k, top - 0.45 * k, z),
        at(s, x + 1.1 * k, top - 0.8 * k, z),
        at(s, x, top - 0.8 * k, z),
      ],
      shade(color, -0.25),
    );
    blob(s, x, GROUND_Y + 3.25 * k, z, 0.1, s.env.trim);
  },
  crates: (s, x, z, k) => {
    box(s, x - 0.2, GROUND_Y, z - 0.1, 0.42 * k, 0.8 * k, 0.42 * k, '#8a6440');
    box(
      s,
      x - 0.2,
      GROUND_Y + 0.8 * k,
      z - 0.1,
      0.28 * k,
      0.5 * k,
      0.28 * k,
      '#9a7450',
    );
    cylinder(
      s,
      x + 0.55 * k,
      GROUND_Y,
      z + 0.35 * k,
      0.3 * k,
      0.75 * k,
      '#6e4a2e',
    );
  },
  tower: (s, x, z, k) => {
    cylinder(s, x, GROUND_Y, z, 0.85 * k, 3.4 * k, '#6e6668');
    cylinder(s, x, GROUND_Y + 3.4 * k, z, 1.0 * k, 0.4 * k, '#7c7476');
    cone(s, x, GROUND_Y + 3.8 * k, z, 1.05 * k, 1.8 * k, '#6a2c34');
    const win = at(s, x + 0.5 * k, GROUND_Y + 2.4 * k, z + 0.7 * k);
    s.ctx.fillStyle = s.env.glow;
    s.ctx.fillRect(win.x - 3, win.y - 8, 0.18 * s.p.scale, 0.45 * s.p.scale);
  },
  brazier: (s, x, z, k) => {
    cylinder(s, x, GROUND_Y, z, 0.12 * k, 0.8 * k, '#3a3436');
    cylinder(s, x, GROUND_Y + 0.8 * k, z, 0.4 * k, 0.25 * k, '#4a4244');
    flame(s, x, GROUND_Y + 1.05 * k, z, k);
  },
  wall: (s, x, z, k) => {
    const alongX = z < -5;
    const hw = alongX ? 1.1 : 0.3;
    const hd = alongX ? 0.3 : 1.1;
    box(s, x, GROUND_Y, z, hw, 1.1 * k, hd, '#6e6668');
    for (const o of [-0.8, 0, 0.8]) {
      box(
        s,
        x + (alongX ? o : 0),
        GROUND_Y + 1.1 * k,
        z + (alongX ? 0 : o),
        0.25,
        0.3,
        0.25,
        '#7c7476',
      );
    }
  },
  sandbags: (s, x, z, k) => {
    for (let row = 0; row < 2; row += 1) {
      for (let i = -1; i <= 1 - row; i += 1) {
        box(
          s,
          x + (i + row * 0.5) * 0.62 * k,
          GROUND_Y + row * 0.3 * k,
          z,
          0.3 * k,
          0.3 * k,
          0.24 * k,
          '#8a7c5c',
        );
      }
    }
  },
  lamp: (s, x, z, k) => {
    cylinder(s, x, GROUND_Y, z, 0.25 * k, 0.15, s.env.frame);
    cylinder(s, x, GROUND_Y, z, 0.06, 2.5 * k, s.env.trim);
    blob(s, x, GROUND_Y + 2.6 * k, z, 0.24 * k, s.env.glow);
  },
  planter: (s, x, z, k) => {
    box(s, x, GROUND_Y, z, 0.4 * k, 0.6 * k, 0.4 * k, '#5a5048');
    blob(s, x, GROUND_Y + 1.0 * k, z, 0.5 * k, '#3a6a48');
    blob(s, x + 0.25 * k, GROUND_Y + 1.3 * k, z, 0.32 * k, '#467a52');
  },
  column: (s, x, z, k) => {
    box(s, x, GROUND_Y, z, 0.5 * k, 0.3, 0.5 * k, '#6c6862');
    cylinder(s, x, GROUND_Y + 0.3, z, 0.36 * k, 3.6 * k, '#7c7872');
    box(s, x, GROUND_Y + 0.3 + 3.6 * k, z, 0.52 * k, 0.3, 0.52 * k, '#847f78');
  },
  desk: (s, x, z, k) => {
    box(s, x, GROUND_Y, z, 0.8 * k, 0.9 * k, 0.45 * k, '#4a3c34');
    box(s, x, GROUND_Y + 0.9 * k, z, 0.35 * k, 0.45 * k, 0.04, '#6a8ab0');
  },
  shelf: (s, x, z, k) => {
    box(s, x, GROUND_Y, z, 0.9 * k, 3 * k, 0.35, '#5a3620');
    const books = ['#7a2a24', '#2e5a3c', '#a07a30', '#34466a'];
    for (let row = 0; row < 4; row += 1) {
      for (let i = 0; i < 7; i += 1) {
        const bx = x - 0.75 * k + i * 0.22 * k;
        const by = GROUND_Y + (0.3 + row * 0.68) * k;
        const f = z + 0.36;
        poly(
          s.ctx,
          [
            at(s, bx, by, f),
            at(s, bx + 0.18 * k, by, f),
            at(s, bx + 0.18 * k, by + 0.5 * k, f),
            at(s, bx, by + 0.5 * k, f),
          ],
          books[(i + row) % 4] ?? '#000',
        );
      }
    }
  },
};

function paintSky(s: Scene) {
  const { ctx, env, w, h, p } = s;
  const horizon = p.originY - p.scale * 2.6;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, env.skyTop);
  g.addColorStop(
    Math.min(0.6, Math.max(0.15, (horizon / h) * 0.6)),
    env.skyMid,
  );
  g.addColorStop(Math.min(0.8, Math.max(0.3, horizon / h + 0.12)), env.skyLow);
  g.addColorStop(1, env.skyTop);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const shift = (p.sinYaw - 0.5) * w * 0.35;
  const sun = {
    x: w * 0.68 - shift,
    y: Math.max(h * 0.14, horizon - h * 0.16),
  };
  const random = createSeededRandom(11);
  for (let i = 0; i < 90; i += 1) {
    ctx.fillStyle = `rgba(255,255,255,${String(0.1 + random.nextFloat() * 0.5)})`;
    ctx.fillRect(
      random.nextFloat() * w,
      random.nextFloat() * h * 0.3,
      1.5,
      1.5,
    );
  }
  glow(ctx, sun, h * 0.55, env.sun, 0.45);
  ctx.beginPath();
  ctx.arc(sun.x, sun.y, h * 0.045, 0, Math.PI * 2);
  ctx.fillStyle = rgba(env.sun, 0.9);
  ctx.fill();

  for (let layer = 0; layer < 3; layer += 1) {
    paintRidge(
      s,
      layer,
      horizon + layer * h * 0.07,
      shift * (0.4 + layer * 0.5),
    );
  }
}

function paintRidge(s: Scene, layer: number, base: number, shift: number) {
  const { ctx, env, w, h } = s;
  const random = createSeededRandom(100 + layer);
  const color = shade(
    layer === 0 ? env.skyMid : env.skyTop,
    layer === 0 ? -0.25 : -0.1 * layer,
  );
  ctx.save();
  ctx.globalAlpha = 0.55 + layer * 0.22;
  ctx.fillStyle = color;
  const left = -w * 0.3 - shift;
  const span = w * 1.6;
  if (env.backdrop === 'hills') {
    const a = random.nextFloat() * 6;
    ctx.beginPath();
    ctx.moveTo(left, h);
    for (let i = 0; i <= 80; i += 1) {
      const t = i / 80;
      const y =
        base -
        h *
          (0.1 - layer * 0.02) *
          (Math.sin(t * 9 + a) * 0.6 + Math.sin(t * 23 + a * 2) * 0.25 + 0.6);
      ctx.lineTo(left + t * span, y);
    }
    ctx.lineTo(left + span, h);
    ctx.fill();
  } else {
    ctx.fillRect(left, base, span, h);
    let x = left;
    while (x < left + span) {
      const bw = h * (0.04 + random.nextFloat() * 0.07);
      const bh =
        h *
        (0.05 +
          random.nextFloat() * (env.backdrop === 'skyline' ? 0.24 : 0.13));
      ctx.fillStyle = color;
      ctx.fillRect(x, base - bh, bw, bh + 2);
      if (env.backdrop === 'castle') {
        poly(
          ctx,
          [
            { x: x - 4, y: base - bh },
            { x: x + bw / 2, y: base - bh - bw * 0.9 },
            { x: x + bw + 4, y: base - bh },
          ],
          color,
        );
      } else if (env.backdrop === 'arches') {
        ctx.beginPath();
        ctx.arc(x + bw / 2, base - bh, bw / 2, Math.PI, 0);
        ctx.fill();
      }
      ctx.fillStyle = rgba(env.glow, 0.5);
      for (let i = 0; i < (env.backdrop === 'skyline' ? 10 : 2); i += 1) {
        ctx.fillRect(
          x + 4 + random.nextFloat() * (bw - 10),
          base - bh + 6 + random.nextFloat() * (bh - 10),
          3,
          5,
        );
      }
      x +=
        bw +
        (env.backdrop === 'skyline'
          ? 4
          : h * (0.05 + random.nextFloat() * 0.2));
    }
  }
  ctx.restore();
  const fog = ctx.createLinearGradient(0, base - h * 0.08, 0, base + h * 0.1);
  fog.addColorStop(0, rgba(env.fog, 0));
  fog.addColorStop(0.5, rgba(env.fog, 0.22));
  fog.addColorStop(1, rgba(env.fog, 0));
  ctx.fillStyle = fog;
  ctx.fillRect(0, base - h * 0.08, w, h * 0.18);
}

function paintTerrace(s: Scene) {
  const { ctx, env } = s;
  const T = TERRACE;
  const random = createSeededRandom(5);
  const below = at(s, 0, -4, 0);
  glow(ctx, below, s.p.scale * 12, env.glow, 0.12);
  // Tapered underside.
  const apex = at(s, 0.5, -7.5, 0.5);
  const edge = (from: [number, number], to: [number, number], tone: number) => {
    const a = at(s, from[0], GROUND_Y, from[1]);
    const b = at(s, to[0], GROUND_Y, to[1]);
    const pts: Point[] = [a, b];
    for (let i = 8; i >= 0; i -= 1) {
      const t = i / 8;
      const inset = 0.75 + random.nextFloat() * 0.15;
      pts.push(
        at(
          s,
          (from[0] + (to[0] - from[0]) * t) * inset,
          GROUND_Y - 1.6 - random.nextFloat() * 1.6,
          (from[1] + (to[1] - from[1]) * t) * inset,
        ),
      );
    }
    poly(ctx, [a, b, apex], shade(env.cliff, tone - 0.3));
    poly(ctx, pts, shade(env.cliff, tone));
  };
  edge([T, -T], [T, T], -0.35);
  edge([-T, T], [T, T], -0.1);
  box(s, 0, GROUND_Y - 0.5, 0, T, 0.5, T, env.ground);
  // Mottled ground.
  for (let i = 0; i < 160; i += 1) {
    const x = (random.nextFloat() * 2 - 1) * (T - 0.6);
    const z = (random.nextFloat() * 2 - 1) * (T - 0.6);
    const c = at(s, x, GROUND_Y, z);
    const r = (0.15 + random.nextFloat() * 0.5) * s.p.scale;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, r, r * s.p.sinPitch, 0, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? rgba(env.groundAlt, 0.6) : 'rgba(0,0,0,0.07)';
    ctx.fill();
  }
}

function paintTerraceShade(s: Scene) {
  const T = TERRACE;
  const c = at(s, 0, GROUND_Y, 0);
  const g = s.ctx.createRadialGradient(
    c.x,
    c.y,
    s.p.scale * 3,
    c.x,
    c.y,
    s.p.scale * 11,
  );
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.6)');
  poly(
    s.ctx,
    [
      at(s, -T, GROUND_Y, -T),
      at(s, T, GROUND_Y, -T),
      at(s, T, GROUND_Y, T),
      at(s, -T, GROUND_Y, T),
    ],
    g,
  );
}

function paintBoard(s: Scene, side: 'w' | 'b', coordinates: boolean) {
  const { ctx, env, p } = s;
  box(s, 0, GROUND_Y, 0, 4.85, 0.22, 4.85, env.frame);
  box(s, 0, GROUND_Y, 0, 4.6, 0.45, 4.6, env.frame);
  const ring = (r: number) => [
    at(s, -r, 0, -r),
    at(s, r, 0, -r),
    at(s, r, 0, r),
    at(s, -r, 0, r),
  ];
  poly(ctx, ring(4.08), env.trim);
  const random = createSeededRandom(3);
  for (const sq of ALL_SQUARES) {
    const base = isLight(sq) ? env.light : env.dark;
    const pts = squareCorners(p, sq, side);
    poly(ctx, pts, shade(base, (random.nextFloat() - 0.6) * 0.12));
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    poly(ctx, squareCorners(p, sq, side, 0.06), 'rgba(255,255,255,0.03)');
  }
  // Key light from the upper right, falloff toward the near corner.
  const c = at(s, 1.5, 0, -1.5);
  const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, p.scale * 7);
  g.addColorStop(0, rgba(env.sun, 0.22));
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.35)');
  poly(ctx, ring(4), g);

  if (!coordinates) return;
  ctx.fillStyle = rgba(env.trim, 0.9);
  ctx.font = `600 ${String(Math.max(9, p.scale * 0.26))}px 'IBM Plex Mono', monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const sq of ALL_SQUARES) {
    const w = squareCenter(sq, side);
    if (w.z > 3) {
      const l = at(s, w.x, 0, 4.34);
      ctx.fillText(sq.charAt(0), l.x, l.y);
    }
    if (w.x < -3) {
      const l = at(s, -4.34, 0, w.z);
      ctx.fillText(sq.charAt(1), l.x, l.y);
    }
  }
}

function paintProp(s: Scene, prop: PlacedProp) {
  const c = at(s, prop.x - 0.3, GROUND_Y, prop.z + 0.3);
  const r = s.p.scale * prop.size * 0.8;
  s.ctx.beginPath();
  s.ctx.ellipse(c.x, c.y, r, r * s.p.sinPitch, 0, 0, Math.PI * 2);
  s.ctx.fillStyle = 'rgba(0,0,0,0.16)';
  s.ctx.fill();
  PAINTERS[prop.kind](s, prop.x, prop.z, prop.size);
}

export function paintScenery(
  ctx: Ctx,
  p: Projection,
  env: ArenaEnvironment,
  size: { readonly width: number; readonly height: number },
  side: 'w' | 'b',
  coordinates: boolean,
): void {
  const s: Scene = { ctx, p, env, w: size.width, h: size.height };
  paintSky(s);
  paintTerrace(s);
  paintTerraceShade(s);
  const props = placeProps(env).sort(
    (a, b) => depthOf(p, a.x, a.z) - depthOf(p, b.x, b.z),
  );
  for (const prop of props) {
    if (lightHeight(prop) !== null) {
      glow(ctx, at(s, prop.x, GROUND_Y, prop.z), p.scale * 2.6, env.glow, 0.35);
    }
  }
  props.filter((q) => q.far).forEach((q) => paintProp(s, q));
  paintBoard(s, side, coordinates);
  props.filter((q) => !q.far).forEach((q) => paintProp(s, q));
}

export function paintAtmosphere(
  ctx: Ctx,
  p: Projection,
  env: ArenaEnvironment,
  size: { readonly width: number; readonly height: number },
  motes: readonly Mote[],
  props: readonly PlacedProp[],
  t: number,
): void {
  const { width: w, height: h } = size;
  ctx.clearRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  props.forEach((prop, i) => {
    const lh = lightHeight(prop);
    if (lh === null) return;
    const flicker =
      prop.kind === 'lamp'
        ? 1
        : 0.85 + 0.15 * Math.sin(t * 9 + i * 3) * Math.sin(t * 5.3 + i);
    glow(
      ctx,
      project(p, prop.x, GROUND_Y + lh, prop.z),
      p.scale * 1.8 * flicker,
      env.glow,
      0.32,
    );
  });
  // Drifting light shafts.
  for (let i = 0; i < 3; i += 1) {
    const x = w * (0.55 + i * 0.13) + Math.sin(t * 0.2 + i) * 20;
    const g = ctx.createLinearGradient(x, 0, x - w * 0.3, h);
    g.addColorStop(0, rgba(env.sun, 0.035));
    g.addColorStop(1, rgba(env.sun, 0));
    poly(
      ctx,
      [
        { x, y: 0 },
        { x: x + w * 0.05, y: 0 },
        { x: x - w * 0.18, y: h },
        { x: x - w * 0.36, y: h },
      ],
      g,
    );
  }
  const rising = env.particle !== 'ash';
  const color =
    env.particle === 'embers'
      ? env.glow
      : env.particle === 'ash'
        ? '#c8ccd4'
        : env.sun;
  ctx.fillStyle = color;
  for (const m of motes) {
    const travel = (m.y + t * 0.025 * m.speed) % 1;
    const y = (rising ? 1 - travel : travel) * h;
    const x = m.x * w + Math.sin(t * 0.6 + m.phase) * 30;
    ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 1.3 + m.phase));
    ctx.beginPath();
    ctx.arc(x, y, m.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
