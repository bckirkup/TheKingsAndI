import { useMemo, useState } from 'react';

import { PerspectiveBoard } from '../ui/tableMock/PerspectiveBoard';
import {
  OPENING_CHAT,
  TABLE_SEATS,
  moodForSquare,
  pieceConversation,
  type PresenceStatus,
  type TableChannel,
  type TableChatLine,
} from '../ui/tableMock/mockCast';
import {
  applyTableMove,
  legalDestinations,
  occupiedSquares,
  pieceAt,
  sideToMove,
  startingFen,
} from '../ui/tableMock/tableRules';

import '../ui/tableMock/tableMock.css';

export interface TableMockScreenProps {
  readonly onBack: () => void;
}

const CHANNELS: readonly { id: TableChannel; label: string }[] = [
  { id: 'table', label: 'Table' },
  { id: 'whisper', label: 'Whisper' },
  { id: 'facilitator', label: 'Facilitator' },
  { id: 'piece', label: 'Piece' },
];

export function TableMockScreen({ onBack }: TableMockScreenProps): JSX.Element {
  const [fen, setFen] = useState(startingFen);
  const [selected, setSelected] = useState<string | null>(null);
  const [lastMove, setLastMove] = useState<readonly [string, string] | null>(
    null,
  );
  const [channel, setChannel] = useState<TableChannel>('table');
  const [draft, setDraft] = useState('');
  const [chat, setChat] = useState<readonly TableChatLine[]>(OPENING_CHAT);
  const [muted, setMuted] = useState(false);
  const [away, setAway] = useState(false);
  const [moves, setMoves] = useState<readonly string[]>([]);

  const legal = useMemo(
    () => (selected === null ? [] : legalDestinations(fen, selected)),
    [fen, selected],
  );
  const selectedPiece = selected === null ? null : pieceAt(fen, selected);
  const conversation =
    selectedPiece === null || selected === null
      ? [
          'Select a piece on the near board.',
          'Its face, status marker, and spoken line land here.',
        ]
      : pieceConversation(
          selectedPiece.role,
          selected,
          moodForSquare(selected, selectedPiece.role),
        );
  const visibleChat = chat.filter(
    (line) => channel === 'piece' || line.channel === channel,
  );
  const youStatus: PresenceStatus = away ? 'away' : muted ? 'ready' : 'ready';

  const onSquare = (square: string): void => {
    if (selected !== null && legal.includes(square)) {
      const played = applyTableMove(fen, selected, square);
      if (played !== null) {
        setFen(played.fen);
        setLastMove([played.from, played.to]);
        setMoves((current) => [...current, played.san]);
        setSelected(null);
        setChannel('table');
        setChat((current) => [
          ...current,
          {
            id: `move-${played.san}-${String(current.length)}`,
            channel: 'table',
            speaker: 'Table',
            text: `Order played: ${played.san}.`,
            at: clockStamp(current.length),
          },
        ]);
        return;
      }
    }
    const occupant = pieceAt(fen, square);
    if (occupant !== null && occupant.side === sideToMove(fen)) {
      setSelected(square);
      setChannel('piece');
      return;
    }
    setSelected(null);
  };

  const send = (): void => {
    const text = draft.trim();
    if (text === '' || muted) return;
    setChat((current) => [
      ...current,
      {
        id: `local-${String(current.length)}`,
        channel: channel === 'piece' ? 'table' : channel,
        speaker: 'You',
        text,
        at: clockStamp(current.length),
      },
    ]);
    setDraft('');
  };

  return (
    <div className="table-mock">
      <header className="table-mock__top">
        <div>
          <p className="table-mock__brand">The Kings and I</p>
          <h1>Table mock</h1>
          <p className="table-mock__note">
            Edge-down board, frozen prototype pieces, and the room chrome.
            Orders here stay in this mock.
          </p>
        </div>
        <div className="table-mock__top-actions">
          <span className="table-mock__clock">White 14:52</span>
          <span className="table-mock__clock table-mock__clock--opp">
            Black 15:00
          </span>
          <button type="button" className="btn" onClick={onBack}>
            Back to hub
          </button>
        </div>
      </header>

      <ul className="table-mock__seats">
        {TABLE_SEATS.map((seat) => {
          const status = seat.id === 'you' ? youStatus : seat.status;
          return (
            <li key={seat.id} className="table-seat" data-status={status}>
              <span className="table-seat__dot" aria-hidden="true" />
              <strong>{seat.name}</strong>
              <span>{seat.role}</span>
              <em>{seat.id === 'you' && muted ? 'Muted' : seat.marker}</em>
            </li>
          );
        })}
      </ul>

      <div className="table-mock__layout">
        <aside className="table-mock__talk" aria-label="Piece conversation">
          <h2>Conversation</h2>
          {conversation.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {selectedPiece !== null && selected !== null ? (
            <p className="table-mock__meta">
              {selectedPiece.role} · {selected} ·{' '}
              {moodForSquare(selected, selectedPiece.role)}
            </p>
          ) : (
            <p className="table-mock__meta">
              {occupiedSquares(fen).length} pieces on the board
            </p>
          )}
        </aside>

        <section className="table-mock__stage">
          <PerspectiveBoard
            fen={fen}
            selected={selected}
            legal={legal}
            lastMove={lastMove}
            onSquare={onSquare}
          />
          <ol className="table-mock__moves" aria-label="Move list">
            {moves.length === 0 ? (
              <li>No orders yet. Click a piece, then a lit square.</li>
            ) : (
              moves.map((san, index) => (
                <li key={`${san}-${String(index)}`}>
                  {index + 1}. {san}
                </li>
              ))
            )}
          </ol>
        </section>

        <aside className="table-mock__comms" aria-label="Table communication">
          <h2>Room</h2>
          <div className="table-mock__channels">
            {CHANNELS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={item.id === channel ? 'btn btn--primary' : 'btn'}
                aria-pressed={item.id === channel}
                onClick={() => setChannel(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="table-mock__feed">
            {channel === 'piece'
              ? conversation.map((line) => <p key={line}>{line}</p>)
              : visibleChat.map((line) => (
                  <p key={line.id}>
                    <strong>{line.speaker}</strong> · {line.at}
                    <br />
                    {line.text}
                  </p>
                ))}
          </div>
          <label className="table-mock__compose">
            Message
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={3}
              disabled={muted}
            />
          </label>
          <div className="table-mock__comforts">
            <button type="button" className="btn btn--primary" onClick={send}>
              Send
            </button>
            <button
              type="button"
              className="btn"
              aria-pressed={muted}
              onClick={() => setMuted((value) => !value)}
            >
              {muted ? 'Unmute' : 'Mute'}
            </button>
            <button
              type="button"
              className="btn"
              aria-pressed={away}
              onClick={() => setAway((value) => !value)}
            >
              {away ? 'Back' : 'Away'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setChannel('facilitator');
                setChat((current) => [
                  ...current,
                  {
                    id: `ping-${String(current.length)}`,
                    channel: 'facilitator',
                    speaker: 'You',
                    text: 'Need a ruling on the last refusal.',
                    at: clockStamp(current.length),
                  },
                ]);
              }}
            >
              Ping facilitator
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

function clockStamp(index: number): string {
  const minute = 2 + Math.floor(index / 4);
  const second = (index * 7) % 60;
  return `09:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
}
