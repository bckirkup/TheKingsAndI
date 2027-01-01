import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  HELP_COPY,
  INTRO_SEQUENCE,
  REQUIRED_HELP_KEYS,
  REQUIRED_SCENE_KEYS,
  SCENE_COPY,
} from '../src/narrative';
import { scanTraitLeakage } from '../src/narrative/traitLeakage';

const ARITHMETIC = /\b(?:T_i|M_i|B_i|tau|trust:\s*-?\d+|-\d+\s*trust)\b/i;

describe('shell copy packs', () => {
  it('covers the required scene and help keys with non-empty prose', () => {
    expect(SCENE_COPY.beats.map((beat) => beat.key)).toEqual([
      ...REQUIRED_SCENE_KEYS,
    ]);
    expect(HELP_COPY.topics.map((topic) => topic.key)).toEqual([
      ...REQUIRED_HELP_KEYS,
    ]);
    expect(INTRO_SEQUENCE.frames.length).toBeGreaterThanOrEqual(4);
    expect(
      INTRO_SEQUENCE.frames.some((frame) => frame.phase === 'gathering'),
    ).toBe(true);
    expect(INTRO_SEQUENCE.frames.at(-1)?.phase).toBe('theme');
    expect(INTRO_SEQUENCE.frames.map((frame) => frame.key)).toContain(
      'intro.gathering.waiting',
    );
    for (const beat of SCENE_COPY.beats) {
      expect(beat.body.length).toBeGreaterThan(40);
    }
    for (const topic of HELP_COPY.topics) {
      expect(topic.body.length).toBeGreaterThan(40);
    }
  });

  it('keeps player-facing shell copy free of arithmetic and disposition leaks', () => {
    const texts = [
      ...SCENE_COPY.beats.map((beat) => beat.body),
      ...HELP_COPY.topics.map((topic) => topic.body),
      ...INTRO_SEQUENCE.frames.map((frame) => frame.caption),
    ];
    for (const text of texts) {
      expect(text).not.toMatch(ARITHMETIC);
      expect(scanTraitLeakage(text, 'shell')).toEqual([]);
    }
  });

  it('documents a replaceable intro film path and uses in-repo stills', () => {
    expect(INTRO_SEQUENCE.expectedVideo.webm).toBe(
      '/assets/intro/opening.webm',
    );
    expect(INTRO_SEQUENCE.expectedVideo.mp4).toBe('/assets/intro/opening.mp4');
    expect(INTRO_SEQUENCE.expectedVideo.captions).toBe(
      '/assets/intro/opening.vtt',
    );
    expect(INTRO_SEQUENCE.expectedAudio.gathering).toBe(
      '/assets/intro/gathering.wav',
    );
    expect(INTRO_SEQUENCE.expectedAudio.theme).toBe('/assets/intro/theme.wav');
    expect(INTRO_SEQUENCE.placeholderNotice.toLowerCase()).toContain(
      'placeholder',
    );
    expect(INTRO_SEQUENCE.audioNotice.toLowerCase()).toContain('muted');
    expect(INTRO_SEQUENCE.audioNotice.toLowerCase()).toContain('public-domain');
    for (const frame of INTRO_SEQUENCE.frames) {
      expect(frame.still.startsWith('/assets/packs/military/')).toBe(true);
      expect(frame.ensemble.length).toBeGreaterThan(0);
      expect(frame.holdMs).toBeGreaterThan(1000);
      expect(frame.scoreBeat.length).toBeGreaterThan(10);
      for (const still of frame.ensemble) {
        expect(still.startsWith('/assets/packs/military/')).toBe(true);
      }
    }
  });

  it('ships synthesized gathering and theme cues with documented provenance', () => {
    const introDir = join(process.cwd(), 'public', 'assets', 'intro');
    const gathering = readFileSync(join(introDir, 'gathering.wav'));
    const theme = readFileSync(join(introDir, 'theme.wav'));
    expect(gathering.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(theme.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(gathering.byteLength).toBeGreaterThan(100_000);
    expect(theme.byteLength).toBeGreaterThan(50_000);
    const webm = readFileSync(join(introDir, 'opening.webm'));
    const mp4 = readFileSync(join(introDir, 'opening.mp4'));
    const captions = readFileSync(join(introDir, 'opening.vtt'), 'utf8');
    expect(webm.byteLength).toBeGreaterThan(10_000);
    expect(mp4.byteLength).toBeGreaterThan(10_000);
    expect(webm.byteLength).toBeLessThan(512 * 1024);
    expect(mp4.byteLength).toBeLessThan(512 * 1024);
    expect(captions.startsWith('WEBVTT')).toBe(true);
    expect(captions).toContain("commander's seat is still empty");
    const provenance = readFileSync(join(introDir, 'README.md'), 'utf8');
    expect(provenance).toContain('BWV 1007');
    expect(provenance).toContain('1824');
    expect(provenance).toContain('The Entertainer');
    expect(provenance).toContain('1902');
    expect(provenance.toLowerCase()).toContain('no recording loaded');
    expect(provenance.toLowerCase()).toContain('public domain');
  });
});
