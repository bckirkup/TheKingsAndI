/**
 * sprite-pipeline — offline post-processing for sprite raws.
 *
 *   pnpm assets -- --set <pack> [--input <dir>] [--size <WxH>] [--skip-cutout]
 *   pnpm assets -- --set <pack> --preview [--skip-cutout]
 *   pnpm assets -- --set <pack> --check
 *
 * Raws go in assets-src/<pack>/ (gitignored). Each image is cut out with rembg
 * (u2net), trimmed to its alpha bounding box, and fit into the tile box under
 * public/assets/packs/<pack>/ at the 256×320 ship tile. Clip sequences keep one
 * shared crop across their frames so a drop, slide, or stride stays visible
 * after the 256×320 fit. The pack gets a manifest.json (names, sizes,
 * sha256 of every sprite) and a labelled contact-sheet.png for review.
 * --check re-verifies every manifest entry against the file on disk.
 *
 * Requires ImageMagick (`magick`, or the IM6 convert/montage/identify trio).
 * rembg is required only when --skip-cutout is omitted.
 */

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import {
  missingThemeSprites,
  SHIP_TILE_HEIGHT,
  SHIP_TILE_WIDTH,
  themeRequiredSpriteFiles,
  themeShipTile,
} from './spritePackGuard';

const run = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));

const SOURCE_EXTS = new Set(['.png', '.webp', '.jpg', '.jpeg']);
const DEFAULT_SIZE = `${SHIP_TILE_WIDTH}x${SHIP_TILE_HEIGHT}`;
const FONT_CANDIDATES = [
  'DejaVu-Sans',
  'Arial',
  'Segoe-UI',
  'Calibri',
  'Helvetica',
] as const;

interface Options {
  readonly set: string;
  readonly inputDir: string;
  readonly width: number;
  readonly height: number;
  readonly skipCutout: boolean;
  readonly check: boolean;
  readonly preview: boolean;
  readonly outDir: string;
}

interface SpriteEntry {
  readonly file: string;
  readonly source: string;
  readonly width: number;
  readonly height: number;
  readonly sha256: string;
  /** 1 − mean alpha; near 0 means the cutout failed. */
  readonly alphaMean: number;
}

interface Manifest {
  readonly schema: 1;
  readonly set: string;
  readonly tile: { readonly width: number; readonly height: number };
  readonly sprites: readonly SpriteEntry[];
}

function usage(message: string): never {
  console.error(`sprite-pipeline: ${message}`);
  console.error(
    'usage: --set <pack> [--input <dir>] [--out <dir>] [--size <WxH>] [--skip-cutout] [--preview] [--check]',
  );
  process.exit(2);
}

function parseArgs(argv: readonly string[]): Options {
  let set: string | undefined;
  let inputDir: string | undefined;
  let size = DEFAULT_SIZE;
  let skipCutout = false;
  let check = false;
  let preview = false;
  let outDir: string | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') {
      continue;
    }
    if (arg === '--set') {
      i += 1;
      set = argv[i];
    } else if (arg === '--input') {
      i += 1;
      inputDir = argv[i];
    } else if (arg === '--out') {
      i += 1;
      outDir = argv[i];
    } else if (arg === '--size') {
      i += 1;
      size = argv[i] ?? '';
    } else if (arg === '--skip-cutout') {
      skipCutout = true;
    } else if (arg === '--preview') {
      preview = true;
    } else if (arg === '--check') {
      check = true;
    } else {
      usage(`unknown argument: ${String(arg)}`);
    }
  }
  if (set === undefined || set === '') usage('--set <pack> is required');
  const match = /^(\d+)x(\d+)$/.exec(size);
  if (match === null) usage(`--size must be WxH, got "${size}"`);
  const width = Number(match[1]);
  const height = Number(match[2]);
  const packDir = join(root, 'public', 'assets', 'packs', set);
  return {
    set,
    inputDir: inputDir ?? join(root, 'assets-src', set),
    width,
    height,
    skipCutout,
    check,
    preview,
    outDir:
      outDir ??
      (preview ? join(root, 'assets-src', `${set}-preview`) : packDir),
  };
}

async function onPath(command: string): Promise<boolean> {
  const finder = process.platform === 'win32' ? 'where' : 'which';
  try {
    await run(finder, [command]);
    return true;
  } catch {
    return false;
  }
}

interface Tools {
  readonly rembg: string | undefined;
  readonly convert: string;
  readonly montage: string;
  readonly identify: string;
  readonly font: string;
}

async function resolveFont(identifyCmd: string): Promise<string> {
  const [cmd, ...base] = identifyCmd.split(' ');
  try {
    const { stdout } = await run(cmd ?? 'magick', [...base, '-list', 'font']);
    for (const candidate of FONT_CANDIDATES) {
      if (stdout.includes(`Font: ${candidate}`)) return candidate;
    }
  } catch {
    // Fall through to the first candidate; montage will fail loudly if missing.
  }
  return FONT_CANDIDATES[0];
}

async function resolveTools(needRembg: boolean): Promise<Tools> {
  let rembg: string | undefined;
  if (needRembg) {
    if (!(await onPath('rembg'))) {
      throw new Error(
        "rembg not found on PATH (pipx install 'rembg[cpu,cli]')",
      );
    }
    rembg = 'rembg';
  }
  if (await onPath('magick')) {
    const identify = 'magick identify';
    return {
      rembg,
      convert: 'magick',
      montage: 'magick montage',
      identify,
      font: await resolveFont(identify),
    };
  }
  if (process.platform === 'win32') {
    throw new Error(
      'ImageMagick `magick` not found on PATH. Windows convert.exe is not ImageMagick.',
    );
  }
  for (const tool of ['convert', 'montage', 'identify'] as const) {
    if (!(await onPath(tool))) {
      throw new Error(`ImageMagick tool not found on PATH: ${tool}`);
    }
  }
  return {
    rembg,
    convert: 'convert',
    montage: 'montage',
    identify: 'identify',
    font: await resolveFont('identify'),
  };
}

function spriteName(filename: string): string {
  const stem = basename(filename, extname(filename));
  const normalized = stem
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (normalized === '') {
    throw new Error(`cannot derive a sprite name from "${filename}"`);
  }
  return normalized;
}

const CLIP_FRAME_IDS = [
  'enter',
  'walk',
  'refuse',
  'capture_victor',
  'capture_victim',
  'promote',
  'desert',
  'victory',
  'mourn',
  'place',
  'slide',
  'tip',
] as const;

export interface AlphaBox {
  readonly width: number;
  readonly height: number;
  readonly x: number;
  readonly y: number;
}

/** Group key for one clip sequence, or undefined for a mood still. */
export function clipSequenceKey(filename: string): string | undefined {
  const stem = basename(filename, extname(filename)).toLowerCase();
  const ids = CLIP_FRAME_IDS.join('|');
  const match = new RegExp(`^(white|black)-([a-z]+)-(${ids})-(\\d{2})$`).exec(
    stem,
  );
  if (match === null) return undefined;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function parseAlphaBBox(raw: string): AlphaBox {
  const match = /^(\d+)x(\d+)\+(\d+)\+(\d+)$/.exec(raw.trim());
  if (match === null) {
    throw new Error(`unreadable alpha bbox "${raw}"`);
  }
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width <= 0 || height <= 0) {
    throw new Error(`empty alpha bbox "${raw}"`);
  }
  return {
    width,
    height,
    x: Number(match[3]),
    y: Number(match[4]),
  };
}

export function unionAlphaBoxes(
  boxes: readonly AlphaBox[],
  pad: number,
  canvasWidth: number,
  canvasHeight: number,
): AlphaBox {
  if (boxes.length === 0) {
    throw new Error('cannot union an empty alpha box list');
  }
  let left = canvasWidth;
  let top = canvasHeight;
  let right = 0;
  let bottom = 0;
  for (const box of boxes) {
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.width);
    bottom = Math.max(bottom, box.y + box.height);
  }
  left = Math.max(0, left - pad);
  top = Math.max(0, top - pad);
  right = Math.min(canvasWidth, right + pad);
  bottom = Math.min(canvasHeight, bottom + pad);
  return {
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
    x: left,
    y: top,
  };
}

async function sha256(path: string): Promise<string> {
  return createHash('sha256')
    .update(await readFile(path))
    .digest('hex');
}

async function readThemeManifest(set: string): Promise<unknown | undefined> {
  try {
    return JSON.parse(
      await readFile(
        join(root, 'public', 'assets', 'themes', set, 'manifest.json'),
        'utf8',
      ),
    ) as unknown;
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      return undefined;
    }
    throw error;
  }
}

async function assertShippedPackCoverage(
  opts: Options,
  produced: readonly string[],
): Promise<void> {
  const shipped = resolve(join(root, 'public', 'assets', 'packs', opts.set));
  if (resolve(opts.outDir) !== shipped) return;
  const theme = await readThemeManifest(opts.set);
  if (theme === undefined) return;
  const missing = missingThemeSprites(
    themeRequiredSpriteFiles(theme, opts.set),
    produced,
  );
  if (missing.length > 0) {
    throw new Error(
      `refusing to replace pack ${opts.set}: staged build is missing ${missing.join(', ')}`,
    );
  }
  const tile = themeShipTile(theme);
  if (opts.width !== tile.width || opts.height !== tile.height) {
    throw new Error(
      `refusing to replace pack ${opts.set}: staged tile ${opts.width}x${opts.height} != theme ${tile.width}x${tile.height}`,
    );
  }
}

async function build(opts: Options, tools: Tools): Promise<void> {
  const outDir = opts.outDir;
  const tmpDir = join(outDir, '.work');
  await mkdir(tmpDir, { recursive: true });
  const sources = (await readdir(opts.inputDir))
    .filter((f) => SOURCE_EXTS.has(extname(f).toLowerCase()))
    .sort();
  if (sources.length === 0) {
    throw new Error(`no source images in ${opts.inputDir}`);
  }
  await assertShippedPackCoverage(
    opts,
    sources.map((source) => `${spriteName(source)}.png`),
  );
  const sprites: SpriteEntry[] = [];
  for (const source of sources) {
    const name = spriteName(source);
    const cutout = join(tmpDir, `${name}.cut.png`);
    if (opts.skipCutout) {
      await copyFile(join(opts.inputDir, source), cutout);
    } else {
      if (tools.rembg === undefined) {
        throw new Error('rembg is required unless --skip-cutout is set');
      }
      await run(tools.rembg, ['i', join(opts.inputDir, source), cutout]);
    }
  }
  const clipCrops = await sharedClipCrops(tools, tmpDir, sources);
  for (const source of sources) {
    const name = spriteName(source);
    const cutout = join(tmpDir, `${name}.cut.png`);
    const target = join(outDir, `${name}.png`);
    const sequence = clipSequenceKey(source);
    const crop = sequence === undefined ? undefined : clipCrops.get(sequence);
    const fit = [
      '-resize',
      `${opts.width}x${opts.height}`,
      '-background',
      'none',
      '-gravity',
      'center',
      '-extent',
      `${opts.width}x${opts.height}`,
      target,
    ];
    if (crop === undefined) {
      await run(tools.convert, [cutout, '-trim', '+repage', ...fit]);
    } else {
      await run(tools.convert, [
        cutout,
        '-crop',
        `${crop.width}x${crop.height}+${crop.x}+${crop.y}`,
        '+repage',
        ...fit,
      ]);
    }
    const info = await identify(tools, target);
    sprites.push({
      file: `${name}.png`,
      source,
      width: opts.width,
      height: opts.height,
      sha256: await sha256(target),
      alphaMean: info.alphaMean,
    });
    console.log(`${opts.set}/${name}.png <- ${source}`);
  }
  const manifest: Manifest = {
    schema: 1,
    set: opts.set,
    tile: { width: opts.width, height: opts.height },
    sprites,
  };
  await writeFile(
    join(outDir, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  const [magickCmd, ...magickBase] = tools.montage.split(' ');
  await run(magickCmd ?? 'montage', [
    ...magickBase,
    '-label',
    '%f',
    '-font',
    tools.font,
    '-pointsize',
    '14',
    ...sprites.map((s) => join(outDir, s.file)),
    '-tile',
    '6x',
    '-geometry',
    '+8+8',
    '-background',
    '#202020',
    '-fill',
    'white',
    join(outDir, 'contact-sheet.png'),
  ]);
  await rm(tmpDir, { recursive: true, force: true });
  const keep = new Set([
    ...sprites.map((sprite) => sprite.file),
    'contact-sheet.png',
    'manifest.json',
  ]);
  for (const file of await readdir(outDir)) {
    if (SOURCE_EXTS.has(extname(file).toLowerCase()) && !keep.has(file)) {
      await rm(join(outDir, file), { force: true });
    }
  }
  console.log(
    `wrote ${sprites.length} sprites + manifest.json + contact-sheet.png to ${outDir}`,
  );
}

async function readAlphaFrame(
  tools: Tools,
  path: string,
): Promise<{
  readonly canvasWidth: number;
  readonly canvasHeight: number;
  readonly box: AlphaBox;
}> {
  const [identifyCmd, ...identifyBase] = tools.identify.split(' ');
  const { stdout } = await run(identifyCmd ?? 'identify', [
    ...identifyBase,
    '-format',
    '%w %h %@',
    path,
  ]);
  const parts = stdout.trim().split(/\s+/);
  const canvasWidth = Number(parts[0]);
  const canvasHeight = Number(parts[1]);
  const box = parseAlphaBBox(parts[2] ?? '');
  if (!Number.isFinite(canvasWidth) || !Number.isFinite(canvasHeight)) {
    throw new Error(`unreadable canvas size for ${path}`);
  }
  return { canvasWidth, canvasHeight, box };
}

async function sharedClipCrops(
  tools: Tools,
  tmpDir: string,
  sources: readonly string[],
): Promise<ReadonlyMap<string, AlphaBox>> {
  const members = new Map<string, string[]>();
  for (const source of sources) {
    const key = clipSequenceKey(source);
    if (key === undefined) continue;
    const list = members.get(key) ?? [];
    list.push(source);
    members.set(key, list);
  }
  const crops = new Map<string, AlphaBox>();
  for (const [key, group] of members) {
    if (group.length < 2) continue;
    const frames = [];
    for (const source of group) {
      frames.push(
        await readAlphaFrame(
          tools,
          join(tmpDir, `${spriteName(source)}.cut.png`),
        ),
      );
    }
    const canvasWidth = frames[0]?.canvasWidth ?? 0;
    const canvasHeight = frames[0]?.canvasHeight ?? 0;
    for (const frame of frames) {
      if (
        frame.canvasWidth !== canvasWidth ||
        frame.canvasHeight !== canvasHeight
      ) {
        throw new Error(`clip ${key} mixes canvas sizes`);
      }
    }
    crops.set(
      key,
      unionAlphaBoxes(
        frames.map((frame) => frame.box),
        8,
        canvasWidth,
        canvasHeight,
      ),
    );
  }
  return crops;
}

interface IdentifyInfo {
  readonly width: number;
  readonly height: number;
  readonly opaque: boolean;
  readonly alphaMean: number;
}

async function identify(tools: Tools, path: string): Promise<IdentifyInfo> {
  const [cmd, ...base] = tools.identify.split(' ');
  const { stdout } = await run(cmd ?? 'identify', [
    ...base,
    '-format',
    '%w %h %[opaque] %[fx:1-mean.a]',
    path,
  ]);
  const parts = stdout.trim().split(/\s+/);
  const width = Number(parts[0]);
  const height = Number(parts[1]);
  return {
    width,
    height,
    opaque: parts[2] === 'True',
    alphaMean: Number(parts[3]),
  };
}

async function check(opts: Options, tools: Tools): Promise<void> {
  const outDir = join(root, 'public', 'assets', 'packs', opts.set);
  const manifest = JSON.parse(
    await readFile(join(outDir, 'manifest.json'), 'utf8'),
  ) as Manifest;
  const findings: string[] = [];
  const listed = new Set(manifest.sprites.map((s) => s.file));
  for (const entry of manifest.sprites) {
    const path = join(outDir, entry.file);
    let info: IdentifyInfo;
    try {
      info = await identify(tools, path);
    } catch {
      findings.push(`${entry.file}: missing or unreadable`);
      continue;
    }
    if (
      info.width !== manifest.tile.width ||
      info.height !== manifest.tile.height
    ) {
      findings.push(
        `${entry.file}: size ${info.width}x${info.height} != tile ${manifest.tile.width}x${manifest.tile.height}`,
      );
    }
    if (info.opaque || info.alphaMean < 0.05) {
      findings.push(
        `${entry.file}: no transparent pixels (alphaMean=${info.alphaMean.toFixed(3)}) — background removal failed`,
      );
    }
    if ((await sha256(path)) !== entry.sha256) {
      findings.push(`${entry.file}: sha256 drifted from manifest`);
    }
  }
  for (const file of await readdir(outDir)) {
    if (
      SOURCE_EXTS.has(extname(file).toLowerCase()) &&
      file !== 'contact-sheet.png' &&
      !listed.has(file)
    ) {
      findings.push(`${file}: on disk but absent from manifest`);
    }
  }
  const theme = await readThemeManifest(opts.set);
  if (theme !== undefined) {
    const tile = themeShipTile(theme);
    if (
      manifest.tile.width !== tile.width ||
      manifest.tile.height !== tile.height
    ) {
      findings.push(
        `pack tile ${manifest.tile.width}x${manifest.tile.height} != theme ${tile.width}x${tile.height}`,
      );
    }
    const onDisk = await readdir(outDir);
    for (const file of missingThemeSprites(
      themeRequiredSpriteFiles(theme, opts.set),
      onDisk,
    )) {
      findings.push(`${file}: required by theme manifest but absent from pack`);
    }
  }
  for (const finding of findings) console.error(`FAIL ${finding}`);
  if (findings.length > 0) process.exitCode = 1;
  else
    console.log(
      `pack ${opts.set}: ${manifest.sprites.length} sprites verified against manifest`,
    );
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));
  const tools = await resolveTools(!opts.check && !opts.skipCutout);
  if (opts.check) await check(opts, tools);
  else await build(opts, tools);
}

const entry = process.argv[1] ?? '';
if (entry.endsWith('sprite-pipeline.ts')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
