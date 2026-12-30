import type { ReactNode } from 'react';

import { IconButton } from './ArenaWindow';
import type { ArenaPrompt } from './model';
import type { ArenaSettings } from './settings';

export function PromptCard({
  prompt,
  prefs,
  portrait,
  busy,
  onDismiss,
}: {
  readonly prompt: ArenaPrompt;
  readonly prefs: ArenaSettings['prompts'];
  readonly portrait: ReactNode;
  readonly busy: boolean;
  readonly onDismiss: () => void;
}): JSX.Element {
  const full = prefs.detail === 'full';
  return (
    <section
      key={prompt.id}
      className="arena-prompt"
      role={prompt.optional ? 'status' : 'alertdialog'}
      aria-label={prompt.title}
      data-tone={prompt.tone}
      data-placement={prefs.placement}
      data-detail={prefs.detail}
    >
      {portrait === null ? null : (
        <span className="arena-portrait arena-prompt__art">{portrait}</span>
      )}
      <div className="arena-prompt__main">
        <p className="arena-prompt__kicker">{prompt.kicker}</p>
        <h2>{prompt.title}</h2>
        {full && prompt.quote !== null ? (
          <blockquote>“{prompt.quote}”</blockquote>
        ) : null}
        <p>{prompt.body}</p>
        {full && prompt.facts.length > 0 ? (
          <dl>
            {prompt.facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {prompt.actions.length > 0 ? (
          <div className="arena-prompt__actions">
            {prompt.actions.map((action, i) => (
              <button
                key={action.id}
                type="button"
                className={`arena-btn arena-btn--${action.kind}`}
                disabled={busy}
                onClick={action.run}
              >
                {prefs.hotkeys ? <kbd>{i + 1}</kbd> : null}
                {action.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {prompt.optional ? (
        <IconButton label="Dismiss notice" glyph="×" onClick={onDismiss} />
      ) : null}
    </section>
  );
}
