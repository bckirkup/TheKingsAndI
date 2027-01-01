import { useEffect, useRef } from 'react';

import type { HelpCopy } from '../../narrative';

export interface HelpPanelProps {
  readonly copy: HelpCopy;
  readonly onClose: () => void;
  readonly onReplayIntro: () => void;
  readonly onReplayScene: () => void;
}

export function HelpPanel({
  copy,
  onClose,
  onReplayIntro,
  onReplayScene,
}: HelpPanelProps): JSX.Element {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="help-panel" role="presentation" onClick={onClose}>
      <div
        className="help-panel__sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="help-title">{copy.title}</h2>
        {copy.topics.map((topic) => (
          <article key={topic.key} className="help-panel__topic">
            <h3>{topic.title}</h3>
            <p>{topic.body}</p>
          </article>
        ))}
        <div className="shell-screen__actions">
          <button type="button" className="btn" onClick={onReplayIntro}>
            Replay opening sequence
          </button>
          <button type="button" className="btn" onClick={onReplayScene}>
            Replay appointment scene
          </button>
          <button
            ref={closeRef}
            type="button"
            className="btn btn--primary"
            onClick={onClose}
          >
            {copy.closeLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
