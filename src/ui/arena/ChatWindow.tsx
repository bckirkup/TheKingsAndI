import { useEffect, useRef, useState } from 'react';

import { ArenaWindow, IconButton } from './ArenaWindow';
import { plyStamp, visibleChat, type ChatLine } from './model';
import {
  CHAT_CHANNEL_LABEL,
  CHAT_CHANNELS,
  toggleMember,
  type ArenaSettings,
  type ChatWindowConfig,
} from './settings';

export interface ChatWindowProps {
  readonly config: ChatWindowConfig;
  readonly prefs: ArenaSettings['chat'];
  readonly lines: readonly ChatLine[];
  readonly onConfig: (patch: Partial<Omit<ChatWindowConfig, 'id'>>) => void;
  /** Returns an error message, or null when the text was accepted. */
  readonly onSend: (text: string) => string | null;
  readonly onFocusPiece: (id: string) => void;
}

export function ChatWindow({
  config,
  prefs,
  lines,
  onConfig,
  onSend,
  onFocusPiece,
}: ChatWindowProps): JSX.Element {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLOListElement | null>(null);
  const shown = visibleChat(lines, config.channels);
  const lastId = shown.at(-1)?.id;

  useEffect(() => {
    const el = list.current;
    if (el !== null) el.scrollTop = el.scrollHeight;
  }, [lastId, config.collapsed]);

  return (
    <ArenaWindow
      title={config.title}
      frame={config}
      onFrame={onConfig}
      grow
      tools={
        <IconButton
          label={`Choose channels for ${config.title}`}
          glyph="⚙"
          pressed={editing}
          onClick={() => {
            setEditing(!editing);
            if (config.collapsed) onConfig({ collapsed: false });
          }}
        />
      }
    >
      {editing ? (
        <div className="arena-chips arena-window__tools">
          {CHAT_CHANNELS.map((channel) => (
            <button
              key={channel}
              type="button"
              className="arena-chip"
              data-channel={channel}
              aria-pressed={config.channels.includes(channel)}
              onClick={() => {
                onConfig({
                  channels: toggleMember(
                    config.channels,
                    channel,
                    CHAT_CHANNELS,
                  ),
                });
              }}
            >
              {CHAT_CHANNEL_LABEL[channel]}
            </button>
          ))}
        </div>
      ) : null}
      <ol
        ref={list}
        className="arena-chat"
        data-size={prefs.textSize}
        aria-live="polite"
      >
        {shown.length === 0 ? (
          <li className="arena-empty">
            {config.channels.length === 0
              ? 'No channels selected. Use ⚙ to choose some.'
              : 'Quiet for now.'}
          </li>
        ) : null}
        {shown.map((line) => (
          <li key={line.id} data-channel={line.channel} data-tone={line.tone}>
            {prefs.stamps ? <time>{plyStamp(line.ply)}</time> : null}
            {line.pieceId === null ? (
              <b>{line.speaker}</b>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (line.pieceId !== null) onFocusPiece(line.pieceId);
                }}
              >
                {line.speaker}
              </button>
            )}{' '}
            <span>{line.text}</span>
          </li>
        ))}
      </ol>
      {error === null ? null : (
        <p className="arena-chat__error" role="alert">
          {error}
        </p>
      )}
      {prefs.composer ? (
        <form
          className="arena-compose"
          onSubmit={(event) => {
            event.preventDefault();
            const problem = onSend(draft);
            setError(problem);
            if (problem === null) setDraft('');
          }}
        >
          <input
            value={draft}
            maxLength={280}
            aria-label={`Message in ${config.title}`}
            placeholder="Note, or an order like e2e4"
            onChange={(event) => {
              setDraft(event.target.value);
              setError(null);
            }}
          />
          <button type="submit" className="arena-btn">
            Send
          </button>
        </form>
      ) : null}
    </ArenaWindow>
  );
}
