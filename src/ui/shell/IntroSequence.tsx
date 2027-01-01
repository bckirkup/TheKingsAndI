import { useEffect, useRef, useState } from 'react';

import type { IntroSequenceCopy } from '../../narrative';
import { shellModalOpen } from './modalGuard';

export interface IntroSequenceProps {
  readonly copy: IntroSequenceCopy;
  readonly reducedMotion: boolean;
  readonly onSkip: () => void;
  readonly onFinished: () => void;
}

async function assetExists(
  url: string,
  kind: 'audio' | 'video',
): Promise<boolean> {
  try {
    const response = await fetch(url, { method: 'HEAD' });
    if (!response.ok) return false;
    const type = response.headers.get('content-type') ?? '';
    return type.startsWith(`${kind}/`);
  } catch {
    return false;
  }
}

export function IntroSequence({
  copy,
  reducedMotion,
  onSkip,
  onFinished,
}: IntroSequenceProps): JSX.Element {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [gatheringAudio, setGatheringAudio] = useState(false);
  const [themeAudio, setThemeAudio] = useState(false);
  const [playing, setPlaying] = useState(!reducedMotion);
  const [muted, setMuted] = useState(true);
  const [frameIndex, setFrameIndex] = useState(0);
  const [captionsOn, setCaptionsOn] = useState(true);
  const frame = copy.frames[frameIndex];
  const useVideo = videoReady && !videoFailed;
  const phase = frame?.phase ?? 'gathering';

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const hasWebm = await assetExists(copy.expectedVideo.webm, 'video');
      const hasMp4 = hasWebm
        ? false
        : await assetExists(copy.expectedVideo.mp4, 'video');
      const hasGathering = await assetExists(
        copy.expectedAudio.gathering,
        'audio',
      );
      const hasTheme = await assetExists(copy.expectedAudio.theme, 'audio');
      if (!cancelled) {
        setVideoReady(hasWebm || hasMp4);
        setGatheringAudio(hasGathering);
        setThemeAudio(hasTheme);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    copy.expectedAudio.gathering,
    copy.expectedAudio.theme,
    copy.expectedVideo.mp4,
    copy.expectedVideo.webm,
  ]);

  useEffect(() => {
    if (useVideo || !playing) return;
    if (frame === undefined) return;
    const timer = window.setTimeout(() => {
      if (frameIndex >= copy.frames.length - 1) {
        onFinished();
        return;
      }
      setFrameIndex((index) => index + 1);
    }, frame.holdMs);
    return () => window.clearTimeout(timer);
  }, [copy.frames.length, frame, frameIndex, onFinished, playing, useVideo]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio === null || useVideo) return;
    const src =
      phase === 'theme' && themeAudio
        ? copy.expectedAudio.theme
        : phase === 'gathering' && gatheringAudio
          ? copy.expectedAudio.gathering
          : null;
    if (src === null) {
      audio.pause();
      audio.removeAttribute('src');
      return;
    }
    if (audio.getAttribute('src') !== src) {
      audio.src = src;
    }
    audio.muted = muted;
    if (playing) {
      void audio.play().catch(() => undefined);
    } else {
      audio.pause();
    }
  }, [
    copy.expectedAudio.gathering,
    copy.expectedAudio.theme,
    gatheringAudio,
    muted,
    phase,
    playing,
    themeAudio,
    useVideo,
  ]);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (audio !== null) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (shellModalOpen()) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onSkip();
        return;
      }
      if (event.key === 'm') {
        event.preventDefault();
        setMuted((value) => !value);
        return;
      }
      if (event.key === ' ' || event.key === 'k') {
        event.preventDefault();
        setPlaying((value) => !value);
        setMuted(false);
        const video = videoRef.current;
        if (video !== null) {
          if (video.paused) void video.play();
          else video.pause();
        }
        return;
      }
      if (event.key === 'ArrowRight' && !useVideo) {
        event.preventDefault();
        if (frameIndex >= copy.frames.length - 1) onFinished();
        else setFrameIndex((index) => index + 1);
        return;
      }
      if (event.key === 'ArrowLeft' && !useVideo && frameIndex > 0) {
        event.preventDefault();
        setFrameIndex((index) => index - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [copy.frames.length, frameIndex, onFinished, onSkip, useVideo]);

  const phaseLabel = phase === 'theme' ? 'The appointment' : 'The gathering';

  return (
    <section className="shell-screen" aria-labelledby="intro-title">
      <div className="shell-screen__inner shell-screen__inner--intro">
        <p className="shell-screen__kicker">{copy.subtitle}</p>
        <h1 id="intro-title" className="shell-screen__title">
          {copy.title}
        </h1>
        {useVideo ? null : (
          <>
            <p className="shell-screen__note">{copy.placeholderNotice}</p>
            {gatheringAudio || themeAudio ? null : (
              <p className="shell-screen__note">{copy.audioNotice}</p>
            )}
          </>
        )}
        <div
          className={
            phase === 'theme'
              ? 'intro-stage intro-stage--theme'
              : 'intro-stage intro-stage--gathering'
          }
        >
          <audio ref={audioRef} preload="auto" muted />
          {useVideo ? (
            <video
              ref={videoRef}
              className="intro-stage__video"
              poster={copy.expectedVideo.poster}
              controls
              playsInline
              muted={muted}
              autoPlay={!reducedMotion}
              onEnded={onFinished}
              onError={() => setVideoFailed(true)}
            >
              <source src={copy.expectedVideo.webm} type="video/webm" />
              <source src={copy.expectedVideo.mp4} type="video/mp4" />
              <track
                kind="captions"
                src={copy.expectedVideo.captions}
                srcLang="en"
                label={copy.captionsLabel}
                default={captionsOn}
              />
            </video>
          ) : frame === undefined ? (
            <p>The introduction stills are unavailable.</p>
          ) : (
            <>
              <p className="intro-stage__phase">{phaseLabel}</p>
              <div className="intro-stage__ensemble" aria-hidden="true">
                {frame.ensemble.map((still) => (
                  <img
                    key={`${frame.key}:${still}`}
                    className="intro-stage__still"
                    src={still}
                    alt=""
                  />
                ))}
              </div>
              <div className="intro-stage__seat" aria-hidden="true">
                Commander
              </div>
              {captionsOn ? (
                <>
                  <p className="intro-stage__caption" aria-live="polite">
                    {frame.caption}
                  </p>
                  <p className="intro-stage__score" aria-live="polite">
                    {frame.scoreBeat}
                  </p>
                </>
              ) : (
                <p className="intro-stage__caption" aria-live="polite">
                  Captions off
                </p>
              )}
            </>
          )}
        </div>
        {useVideo ? (
          <p className="shell-screen__note">{copy.audioNotice}</p>
        ) : (
          <p className="shell-screen__progress">
            {Math.min(frameIndex + 1, copy.frames.length)} /{' '}
            {copy.frames.length}
          </p>
        )}
        <div className="shell-screen__actions">
          {useVideo ? (
            <button
              type="button"
              className="btn"
              aria-pressed={!muted}
              onClick={() => {
                setMuted((value) => !value);
                const video = videoRef.current;
                if (video !== null) video.muted = !video.muted;
              }}
            >
              {muted ? copy.unmuteLabel : copy.muteLabel}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn"
                disabled={frameIndex === 0}
                onClick={() => setFrameIndex((index) => Math.max(0, index - 1))}
              >
                Back
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setPlaying((value) => !value);
                  setMuted(false);
                }}
              >
                {playing ? copy.pauseLabel : copy.playLabel}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  if (frameIndex >= copy.frames.length - 1) onFinished();
                  else setFrameIndex((index) => index + 1);
                }}
              >
                Next
              </button>
              <button
                type="button"
                className="btn"
                aria-pressed={!muted}
                onClick={() => setMuted((value) => !value)}
              >
                {muted ? copy.unmuteLabel : copy.muteLabel}
              </button>
            </>
          )}
          <button
            type="button"
            className="btn"
            aria-pressed={captionsOn}
            onClick={() => {
              setCaptionsOn((value) => {
                const next = !value;
                const video = videoRef.current;
                const track = video?.textTracks[0];
                if (track !== undefined) {
                  track.mode = next ? 'showing' : 'hidden';
                }
                return next;
              });
            }}
          >
            {copy.captionsLabel}
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={onFinished}
          >
            Continue
          </button>
          <button type="button" className="btn" onClick={onSkip}>
            {copy.skipLabel}
          </button>
        </div>
      </div>
    </section>
  );
}
