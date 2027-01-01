import { useEffect } from 'react';

import type { SceneCopy } from '../../narrative';
import { shellModalOpen } from './modalGuard';

export interface SceneSetterProps {
  readonly copy: SceneCopy;
  readonly beatIndex: number;
  readonly onBeatIndex: (index: number) => void;
  readonly onSkip: () => void;
  readonly onFinished: () => void;
}

export function SceneSetter({
  copy,
  beatIndex,
  onBeatIndex,
  onSkip,
  onFinished,
}: SceneSetterProps): JSX.Element {
  const beat = copy.beats[beatIndex];
  const last = beatIndex >= copy.beats.length - 1;

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (shellModalOpen()) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onSkip();
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'Enter') {
        event.preventDefault();
        if (last) onFinished();
        else onBeatIndex(beatIndex + 1);
        return;
      }
      if (event.key === 'ArrowLeft' && beatIndex > 0) {
        event.preventDefault();
        onBeatIndex(beatIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [beatIndex, last, onBeatIndex, onFinished, onSkip]);

  if (beat === undefined) {
    return (
      <section className="shell-screen" aria-live="polite">
        <div className="shell-screen__inner">
          <p>The introduction is unavailable.</p>
          <button type="button" className="btn btn--primary" onClick={onSkip}>
            {copy.skipLabel}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      className="shell-screen"
      aria-labelledby="scene-title"
      aria-describedby="scene-body"
    >
      <div className="shell-screen__inner">
        <p className="shell-screen__kicker">{beat.kicker}</p>
        <h1 id="scene-title" className="shell-screen__title">
          {beat.title}
        </h1>
        <p id="scene-body" className="shell-screen__body">
          {beat.body}
        </p>
        <p className="shell-screen__progress">
          {beatIndex + 1} / {copy.beats.length}
        </p>
        <div className="shell-screen__actions">
          {beatIndex > 0 ? (
            <button
              type="button"
              className="btn"
              onClick={() => onBeatIndex(beatIndex - 1)}
            >
              Back
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              if (last) onFinished();
              else onBeatIndex(beatIndex + 1);
            }}
          >
            {last ? copy.beginLabel : copy.continueLabel}
          </button>
          <button type="button" className="btn" onClick={onSkip}>
            {copy.skipLabel}
          </button>
        </div>
      </div>
    </section>
  );
}
