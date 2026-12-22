/**
 * Read presentation envelopes from a socket the caller already opened.
 * Frames the parser rejects are counted and dropped. This client does not
 * reconnect and does not open a connection of its own.
 */
import {
  parsePresentationEnvelope,
  type PresentationEnvelope,
} from '../contract';

export interface SocketLike {
  addEventListener(
    type: 'message' | 'open' | 'error' | 'close',
    listener: (event: { readonly data?: unknown }) => void,
  ): void;
  removeEventListener(
    type: 'message' | 'open' | 'error' | 'close',
    listener: (event: { readonly data?: unknown }) => void,
  ): void;
  close(): void;
}

export interface WebSocketFeed {
  subscribe(listener: (envelope: PresentationEnvelope) => void): () => void;
  dispose(): void;
  dropped(): number;
}

export function createWebSocketFeed(socket: SocketLike): WebSocketFeed {
  const listeners = new Set<(envelope: PresentationEnvelope) => void>();
  let droppedCount = 0;
  let disposed = false;

  const onMessage = (event: { readonly data?: unknown }): void => {
    if (disposed) return;
    const envelope = readEnvelope(event.data);
    if (envelope === null) {
      droppedCount += 1;
      return;
    }
    for (const listener of [...listeners]) listener(envelope);
  };

  socket.addEventListener('message', onMessage);

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      socket.removeEventListener('message', onMessage);
      socket.close();
    },
    dropped() {
      return droppedCount;
    },
  };
}

function readEnvelope(data: unknown): PresentationEnvelope | null {
  if (typeof data !== 'string') return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  return parsePresentationEnvelope(parsed);
}
