/**
 * Offline generator for the opening score. Uses only Node built-ins.
 * Writes original synthesized WAV cues — no samples, no third-party runtime,
 * no third-party recordings.
 *
 * Public-domain *compositions* are synthesized from the published pitches.
 * A public-domain composition is not a public-domain recording: this script
 * never loads a performance.
 *
 *   node scripts/generate-intro-audio.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Mono 16-bit at 11.025 kHz keeps each cue under the repo's 512 KB added-file
// hook while remaining intelligible as a quiet hall score.
const SAMPLE_RATE = 11025;
const root = join(fileURLToPath(import.meta.url), '..', '..');
const outDir = join(root, 'public', 'assets', 'intro');

/** Equal-temperament A4 = 440. Frequencies used below are computed once. */
const NOTE = {
  D2: 73.42,
  A2: 110.0,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  Bb3: 233.08,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  Eb4: 311.13,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  C5: 523.25,
};

function lcg(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function clamp(value) {
  return Math.max(-1, Math.min(1, value));
}

function writeAscii(view, offset, text) {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function writeWav(path, left, right) {
  const frames = left.length;
  const dataSize = frames * 2;
  const bytes = new ArrayBuffer(44 + dataSize);
  const view = new DataView(bytes);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);
  for (let i = 0; i < frames; i += 1) {
    const mixed = Math.round(clamp((left[i] + right[i]) * 0.5) * 32767);
    view.setInt16(44 + i * 2, mixed, true);
  }
  writeFileSync(path, new Uint8Array(bytes));
}

function envADSR(t, dur, attack, release) {
  if (t < 0 || t > dur) return 0;
  if (t < attack) return t / attack;
  if (t > dur - release) return Math.max(0, (dur - t) / release);
  return 1;
}

function addTone(left, right, start, dur, freq, amp, pan, decay) {
  const startIndex = Math.floor(start * SAMPLE_RATE);
  const count = Math.floor(dur * SAMPLE_RATE);
  for (let i = 0; i < count; i += 1) {
    const index = startIndex + i;
    if (index < 0 || index >= left.length) continue;
    const t = i / SAMPLE_RATE;
    const fundamental = Math.sin(2 * Math.PI * freq * t);
    const overtone = Math.sin(2 * Math.PI * freq * 2.003 * t) * 0.18;
    const sample =
      (fundamental + overtone) *
      amp *
      envADSR(t, dur, 0.02, Math.min(0.35, dur * 0.4)) *
      Math.exp(-decay * t);
    left[index] += sample * (1 - pan) * 0.5 + sample * 0.5;
    right[index] += sample * (1 + pan) * 0.5 + sample * 0.5;
  }
}

function addPhrase(left, right, start, notes, amp, pan, decay) {
  let t = start;
  for (const [freq, dur] of notes) {
    addTone(left, right, t, dur * 0.92, freq, amp, pan, decay);
    t += dur;
  }
  return t;
}

function addNoise(left, right, amp, seed) {
  const rand = lcg(seed);
  let lpL = 0;
  let lpR = 0;
  for (let i = 0; i < left.length; i += 1) {
    const nL = rand() * 2 - 1;
    const nR = rand() * 2 - 1;
    lpL = lpL * 0.97 + nL * 0.03;
    lpR = lpR * 0.97 + nR * 0.03;
    left[i] += lpL * amp;
    right[i] += lpR * amp;
  }
}

function fadeEdges(left, right, fadeSec) {
  const fade = Math.floor(fadeSec * SAMPLE_RATE);
  for (let i = 0; i < fade; i += 1) {
    const g = i / fade;
    left[i] *= g;
    right[i] *= g;
    const j = left.length - 1 - i;
    left[j] *= g;
    right[j] *= g;
  }
}

/**
 * Gathering (~18 s): original hall drone and tuning plucks, plus two
 * public-domain fragments remixed as searching voices that settle toward D.
 *
 * Bach, Cello Suite No. 1 Prelude, BWV 1007 (composed c. 1717–1723;
 * first published 1824): opening broken-chord cell, slowed and fragmented.
 * Joplin, "The Entertainer" (1902): the short chromatic pickup, as a
 * private preparation that does not take over the hall.
 */
function renderGathering() {
  const seconds = 18;
  const frames = seconds * SAMPLE_RATE;
  const left = new Float64Array(frames);
  const right = new Float64Array(frames);
  addNoise(left, right, 0.018, 42);
  addTone(left, right, 0, 18, NOTE.D2, 0.11, -0.15, 0.02);
  addTone(left, right, 0.4, 17.2, NOTE.A2, 0.05, 0.2, 0.015);

  const plucks = [
    [0.6, NOTE.A3, -0.4],
    [1.8, NOTE.Bb3, 0.35],
    [3.1, NOTE.G3, -0.2],
    [4.4, NOTE.F3, 0.45],
    [5.7, 220.4, -0.35],
    [7.0, NOTE.D3, 0.1],
    [8.5, NOTE.E3, -0.25],
    [10.1, NOTE.F3, 0.3],
    [11.6, NOTE.G3, -0.1],
    [13.2, NOTE.A3, 0.2],
    [14.8, NOTE.D3, -0.3],
    [16.2, NOTE.A2, 0.05],
  ];
  for (const [start, freq, pan] of plucks) {
    addTone(left, right, start, 1.4, freq, 0.09, pan, 2.4);
    addTone(left, right, start, 1.1, freq * 2.01, 0.025, pan, 3.1);
  }

  // Bach BWV 1007, bar 1 cell in the cello register, slowed and broken.
  const bachCell = [
    [NOTE.G3, 0.42],
    [NOTE.D4, 0.42],
    [NOTE.B3, 0.42],
    [NOTE.A3, 0.42],
    [NOTE.B3, 0.42],
    [NOTE.D4, 0.42],
    [NOTE.B3, 0.42],
    [NOTE.D4, 0.55],
  ];
  addPhrase(left, right, 3.35, bachCell.slice(0, 4), 0.055, -0.28, 1.6);
  addPhrase(left, right, 6.7, bachCell.slice(2, 6), 0.05, 0.22, 1.5);
  addPhrase(left, right, 9.9, bachCell, 0.048, -0.08, 1.35);
  // The same cell, now settling onto D as the pieces wait.
  addPhrase(
    left,
    right,
    13.6,
    [
      [NOTE.D3, 0.5],
      [NOTE.A3, 0.5],
      [NOTE.F3, 0.5],
      [NOTE.E3, 0.5],
      [NOTE.D3, 0.7],
    ],
    0.04,
    0.05,
    1.2,
  );

  // Joplin 1902 pickup, quiet and off to one side — a private tune-up.
  addPhrase(
    left,
    right,
    10.35,
    [
      [NOTE.D4, 0.16],
      [NOTE.Eb4, 0.16],
      [NOTE.E4, 0.16],
      [NOTE.C5, 0.28],
    ],
    0.038,
    0.42,
    2.2,
  );

  fadeEdges(left, right, 0.35);
  return { left, right };
}

/**
 * Theme (~10 s): original D-Dorian appointment motif, then a short
 * synthesized cadence drawn from the same Bach cell, resolving on an
 * open fifth. The PD fragment is arranged, not quoted as a concert take.
 */
function renderTheme() {
  const seconds = 10;
  const frames = seconds * SAMPLE_RATE;
  const left = new Float64Array(frames);
  const right = new Float64Array(frames);
  addNoise(left, right, 0.01, 7);
  addTone(left, right, 0, 10, NOTE.D2, 0.1, 0, 0.01);
  addTone(left, right, 0, 10, NOTE.A2, 0.06, 0.1, 0.01);
  const motif = [
    [0.15, NOTE.D4, 0.55],
    [0.7, NOTE.A4, 0.5],
    [1.2, NOTE.G4, 0.5],
    [1.7, NOTE.F4, 0.5],
    [2.2, NOTE.E4, 0.55],
    [2.75, NOTE.D4, 0.7],
  ];
  for (const [start, freq, dur] of motif) {
    addTone(left, right, start, dur, freq, 0.14, -0.05, 1.1);
    addTone(left, right, start, dur, freq * 0.5, 0.05, 0.1, 0.8);
  }
  addPhrase(
    left,
    right,
    3.55,
    [
      [NOTE.G3, 0.28],
      [NOTE.D4, 0.28],
      [NOTE.B3, 0.28],
      [NOTE.A3, 0.28],
      [NOTE.D4, 0.55],
    ],
    0.07,
    0.18,
    1.0,
  );
  addTone(left, right, 5.2, 4.4, NOTE.D4, 0.1, -0.2, 0.12);
  addTone(left, right, 5.2, 4.4, NOTE.A4, 0.08, 0.25, 0.12);
  addTone(left, right, 5.4, 4.1, NOTE.D3, 0.07, 0, 0.1);
  fadeEdges(left, right, 0.4);
  return { left, right };
}

mkdirSync(outDir, { recursive: true });
const gathering = renderGathering();
const theme = renderTheme();
writeWav(join(outDir, 'gathering.wav'), gathering.left, gathering.right);
writeWav(join(outDir, 'theme.wav'), theme.left, theme.right);
console.log('Wrote public/assets/intro/gathering.wav and theme.wav');
