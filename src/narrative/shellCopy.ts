import helpPack from './packs/military/help.json';
import introPack from './packs/military/introSequence.json';
import scenePack from './packs/military/scene.json';

export interface SceneBeat {
  readonly key: string;
  readonly kicker: string;
  readonly title: string;
  readonly body: string;
}

export interface SceneCopy {
  readonly title: string;
  readonly skipLabel: string;
  readonly continueLabel: string;
  readonly beginLabel: string;
  readonly replayLabel: string;
  readonly beats: readonly SceneBeat[];
}

export interface HelpTopic {
  readonly key: string;
  readonly title: string;
  readonly body: string;
}

export interface HelpCopy {
  readonly title: string;
  readonly closeLabel: string;
  readonly topics: readonly HelpTopic[];
}

export type IntroPhase = 'gathering' | 'theme';

export interface IntroFrame {
  readonly key: string;
  readonly phase: IntroPhase;
  readonly still: string;
  readonly ensemble: readonly string[];
  readonly caption: string;
  readonly scoreBeat: string;
  readonly holdMs: number;
}

export interface IntroSequenceCopy {
  readonly title: string;
  readonly subtitle: string;
  readonly placeholderNotice: string;
  readonly audioNotice: string;
  readonly expectedVideo: {
    readonly webm: string;
    readonly mp4: string;
    readonly captions: string;
    readonly poster: string;
  };
  readonly expectedAudio: {
    readonly gathering: string;
    readonly theme: string;
  };
  readonly playLabel: string;
  readonly pauseLabel: string;
  readonly skipLabel: string;
  readonly replayLabel: string;
  readonly captionsLabel: string;
  readonly muteLabel: string;
  readonly unmuteLabel: string;
  readonly frames: readonly IntroFrame[];
}

function requireText(value: string, label: string): string {
  if (value.trim().length === 0) {
    throw new Error(`Empty shell copy: ${label}`);
  }
  return value;
}

export const SCENE_COPY: SceneCopy = {
  title: requireText(scenePack.title, 'scene.title'),
  skipLabel: requireText(scenePack.skipLabel, 'scene.skipLabel'),
  continueLabel: requireText(scenePack.continueLabel, 'scene.continueLabel'),
  beginLabel: requireText(scenePack.beginLabel, 'scene.beginLabel'),
  replayLabel: requireText(scenePack.replayLabel, 'scene.replayLabel'),
  beats: scenePack.beats.map((beat) => ({
    key: requireText(beat.key, 'scene.beat.key'),
    kicker: requireText(beat.kicker, `${beat.key}.kicker`),
    title: requireText(beat.title, `${beat.key}.title`),
    body: requireText(beat.body, `${beat.key}.body`),
  })),
};

export const HELP_COPY: HelpCopy = {
  title: requireText(helpPack.title, 'help.title'),
  closeLabel: requireText(helpPack.closeLabel, 'help.closeLabel'),
  topics: helpPack.topics.map((topic) => ({
    key: requireText(topic.key, 'help.topic.key'),
    title: requireText(topic.title, `${topic.key}.title`),
    body: requireText(topic.body, `${topic.key}.body`),
  })),
};

export const INTRO_SEQUENCE: IntroSequenceCopy = {
  title: requireText(introPack.title, 'intro.title'),
  subtitle: requireText(introPack.subtitle, 'intro.subtitle'),
  placeholderNotice: requireText(
    introPack.placeholderNotice,
    'intro.placeholderNotice',
  ),
  audioNotice: requireText(introPack.audioNotice, 'intro.audioNotice'),
  expectedVideo: {
    webm: requireText(introPack.expectedVideo.webm, 'intro.webm'),
    mp4: requireText(introPack.expectedVideo.mp4, 'intro.mp4'),
    captions: requireText(introPack.expectedVideo.captions, 'intro.captions'),
    poster: requireText(introPack.expectedVideo.poster, 'intro.poster'),
  },
  expectedAudio: {
    gathering: requireText(
      introPack.expectedAudio.gathering,
      'intro.audio.gathering',
    ),
    theme: requireText(introPack.expectedAudio.theme, 'intro.audio.theme'),
  },
  playLabel: requireText(introPack.playLabel, 'intro.playLabel'),
  pauseLabel: requireText(introPack.pauseLabel, 'intro.pauseLabel'),
  skipLabel: requireText(introPack.skipLabel, 'intro.skipLabel'),
  replayLabel: requireText(introPack.replayLabel, 'intro.replayLabel'),
  captionsLabel: requireText(introPack.captionsLabel, 'intro.captionsLabel'),
  muteLabel: requireText(introPack.muteLabel, 'intro.muteLabel'),
  unmuteLabel: requireText(introPack.unmuteLabel, 'intro.unmuteLabel'),
  frames: introPack.frames.map((frame) => {
    if (!Number.isInteger(frame.holdMs) || frame.holdMs < 1) {
      throw new Error(`Invalid intro holdMs for ${frame.key}`);
    }
    if (frame.phase !== 'gathering' && frame.phase !== 'theme') {
      throw new Error(`Invalid intro phase for ${frame.key}`);
    }
    if (frame.ensemble.length === 0) {
      throw new Error(`Empty intro ensemble for ${frame.key}`);
    }
    return {
      key: requireText(frame.key, 'intro.frame.key'),
      phase: frame.phase,
      still: requireText(frame.still, `${frame.key}.still`),
      ensemble: frame.ensemble.map((still, index) =>
        requireText(still, `${frame.key}.ensemble.${String(index)}`),
      ),
      caption: requireText(frame.caption, `${frame.key}.caption`),
      scoreBeat: requireText(frame.scoreBeat, `${frame.key}.scoreBeat`),
      holdMs: frame.holdMs,
    };
  }),
};

export const REQUIRED_SCENE_KEYS = [
  'scene.appointment',
  'scene.living_roster',
  'scene.command',
  'scene.refusal',
  'scene.override',
  'scene.desertion',
  'scene.leadership',
] as const;

export const REQUIRED_HELP_KEYS = [
  'help.command',
  'help.refusal',
  'help.override',
  'help.desertion',
  'help.sight',
  'help.save',
  'help.exit',
  'help.intro',
] as const;
