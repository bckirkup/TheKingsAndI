/**
 * Offline compositor for the opening film. Uses ImageMagick and FFmpeg as
 * local tools only — neither is a runtime dependency of the app.
 *
 * Stills come from the military pack. The score is the synthesized WAV pair
 * from `scripts/generate-intro-audio.mjs`. No commercial recording is loaded.
 *
 *   node scripts/generate-intro-film.mjs
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const introDir = join(root, 'public', 'assets', 'intro');
const packDir = join(root, 'public', 'assets', 'packs', 'military');
const sequence = JSON.parse(
  readFileSync(
    join(root, 'src', 'narrative', 'packs', 'military', 'introSequence.json'),
    'utf8',
  ),
);

const WIDTH = 960;
const HEIGHT = 540;
const GATHERING_SEC = 18;
const THEME_SEC = 10;

function which(command) {
  const probe = spawnSync(command, ['-version'], {
    encoding: 'utf8',
  });
  return (
    probe.error === undefined && (probe.status === 0 || probe.status === 1)
  );
}

function run(command, args) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(' ')}\n${result.error?.message ?? ''}\n${result.stderr || result.stdout || ''}`,
    );
  }
  return result;
}

function findOnPath(exe) {
  const probe = spawnSync(
    process.platform === 'win32' ? 'where.exe' : 'which',
    [exe],
    { encoding: 'utf8' },
  );
  if (probe.status !== 0) return null;
  const first = probe.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  return first ?? null;
}

function wingetFfmpeg() {
  const packages = join(
    homedir(),
    'AppData',
    'Local',
    'Microsoft',
    'WinGet',
    'Packages',
  );
  if (!existsSync(packages)) return null;
  for (const entry of readdirSync(packages)) {
    if (!entry.toLowerCase().includes('ffmpeg')) continue;
    const rootDir = join(packages, entry);
    const stack = [rootDir];
    while (stack.length > 0) {
      const dir = stack.pop();
      if (dir === undefined) break;
      for (const child of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, child.name);
        if (child.isDirectory()) stack.push(path);
        else if (child.name.toLowerCase() === 'ffmpeg.exe') return path;
      }
    }
  }
  return null;
}

function findTool(names) {
  for (const name of names) {
    const resolved = findOnPath(name);
    if (resolved !== null && which(resolved)) return resolved;
    if (which(name)) return name;
  }
  if (names.includes('ffmpeg')) {
    const installed = wingetFfmpeg();
    if (installed !== null) return installed;
  }
  throw new Error(`Need one of: ${names.join(', ')}`);
}

function stillPath(url) {
  const name = url.split('/').at(-1);
  if (name === undefined) throw new Error(`Bad still path ${url}`);
  return join(packDir, name);
}

function scaledHolds(frames, phase, targetSec) {
  const subset = frames.filter((frame) => frame.phase === phase);
  const total = subset.reduce((sum, frame) => sum + frame.holdMs, 0);
  return subset.map((frame) => ({
    ...frame,
    durationSec: (frame.holdMs / total) * targetSec,
  }));
}

function vttTimestamp(seconds) {
  const ms = Math.round(seconds * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const milli = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(milli).padStart(3, '0')}`;
}

function composeFrame(magick, frame, outPath) {
  const args = [
    '-size',
    `${WIDTH}x${HEIGHT}`,
    'xc:#0b1220',
    '-fill',
    '#152033',
    '-draw',
    `rectangle 0,${HEIGHT - 118} ${WIDTH},${HEIGHT}`,
  ];
  const sprites = frame.ensemble.map(stillPath);
  const count = sprites.length;
  const spriteW = count >= 6 ? 92 : count >= 4 ? 110 : 128;
  const gap = 18;
  const rowW = count * spriteW + (count - 1) * gap;
  let x = Math.round((WIDTH - rowW) / 2);
  const y = HEIGHT - 118 - Math.round(spriteW * 1.25) - 18;
  for (const sprite of sprites) {
    args.push(
      '(',
      sprite,
      '-resize',
      `${spriteW}x`,
      ')',
      '-geometry',
      `+${x}+${y}`,
      '-composite',
    );
    x += spriteW + gap;
  }
  const font = existsSync('C:/Windows/Fonts/georgia.ttf')
    ? 'C:/Windows/Fonts/georgia.ttf'
    : 'Georgia';
  args.push(
    '-font',
    font,
    '-fill',
    '#d7c7a3',
    '-pointsize',
    '16',
    '-gravity',
    'north',
    '-annotate',
    '+0+28',
    frame.phase === 'theme' ? 'THE APPOINTMENT' : 'THE GATHERING',
    outPath,
  );
  run(magick, args);
}

function main() {
  const magick = findTool(['magick', 'convert']);
  const ffmpeg = findTool(['ffmpeg']);
  mkdirSync(introDir, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'kings-intro-'));
  try {
    const timeline = [
      ...scaledHolds(sequence.frames, 'gathering', GATHERING_SEC),
      ...scaledHolds(sequence.frames, 'theme', THEME_SEC),
    ];
    const concatLines = [];
    let cursor = 0;
    const vtt = ['WEBVTT', ''];
    timeline.forEach((frame, index) => {
      const png = join(work, `frame-${String(index).padStart(2, '0')}.png`);
      composeFrame(magick, frame, png);
      concatLines.push(`file '${png.replaceAll('\\', '/')}'`);
      concatLines.push(`duration ${frame.durationSec.toFixed(3)}`);
      const start = cursor;
      cursor += frame.durationSec;
      vtt.push(
        `${String(index + 1)}`,
        `${vttTimestamp(start)} --> ${vttTimestamp(cursor)}`,
        frame.caption,
        '',
      );
    });
    const last = join(
      work,
      `frame-${String(timeline.length - 1).padStart(2, '0')}.png`,
    );
    concatLines.push(`file '${last.replaceAll('\\', '/')}'`);
    const concatPath = join(work, 'frames.txt');
    writeFileSync(concatPath, `${concatLines.join('\n')}\n`);

    const gathering = join(introDir, 'gathering.wav');
    const theme = join(introDir, 'theme.wav');
    const score = join(work, 'score.wav');
    run(ffmpeg, [
      '-y',
      '-i',
      gathering,
      '-i',
      theme,
      '-filter_complex',
      '[0:a][1:a]concat=n=2:v=0:a=1[a]',
      '-map',
      '[a]',
      score,
    ]);

    const webm = join(introDir, 'opening.webm');
    const mp4 = join(introDir, 'opening.mp4');
    run(ffmpeg, [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatPath,
      '-i',
      score,
      '-vf',
      'fps=12,format=yuv420p',
      '-c:v',
      'libvpx-vp9',
      '-b:v',
      '0',
      '-crf',
      '42',
      '-c:a',
      'libopus',
      '-b:a',
      '32k',
      '-shortest',
      webm,
    ]);
    run(ffmpeg, [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatPath,
      '-i',
      score,
      '-vf',
      'fps=12,format=yuv420p',
      '-c:v',
      'libopenh264',
      '-b:v',
      '180k',
      '-c:a',
      'aac',
      '-b:a',
      '48k',
      '-shortest',
      '-movflags',
      '+faststart',
      mp4,
    ]);
    writeFileSync(join(introDir, 'opening.vtt'), `${vtt.join('\n')}\n`);
    console.log('Wrote opening.webm, opening.mp4, and opening.vtt');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main();
