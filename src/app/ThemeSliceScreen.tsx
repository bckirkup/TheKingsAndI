import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import {
  applyPresentation,
  EMPTY_STUDIO,
  parseThemeManifest,
  roleTheme,
  speechClearMs,
  visibleSpeech,
  THEME_SET_IDS,
  themeManifestUrl,
  type PresentationPiece,
  type StudioBoardState,
  type ThemeManifest,
  type ThemeSetId,
} from '../ui/themeSlice/contract';
import { captureScript, createMockStudioFeed } from '../ui/themeSlice/feed';
import { JuiceBoard } from '../ui/themeSlice/JuiceBoard';

import '../ui/themeSlice/themeSlice.css';

export interface ThemeSliceScreenProps {
  readonly onBack: () => void;
}

export function ThemeSliceScreen({
  onBack,
}: ThemeSliceScreenProps): JSX.Element {
  const [setId, setSetId] = useState<ThemeSetId>(initialTheme);
  const [attempt, setAttempt] = useState(0);
  const [manifest, setManifest] = useState<ThemeManifest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [board, setBoard] = useState<StudioBoardState>(scriptedOpening);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feed] = useState(createMockStudioFeed);
  const reducedMotion = usePrefersReducedMotion();
  const mountGeneration = useRef(0);

  useEffect(() => {
    mountGeneration.current += 1;
    const generation = mountGeneration.current;
    const unsubscribe = feed.subscribe((envelope) => {
      setBoard((current) => applyPresentation(current, envelope.event));
    });
    return () => {
      unsubscribe();
      const seen = generation;
      // StrictMode runs this cleanup and then the effect again immediately.
      // Dispose only when that second subscribe does not replace this one.
      queueMicrotask(() => {
        if (mountGeneration.current === seen) feed.dispose();
      });
    };
  }, [feed]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);
    setManifest(null);
    void (async () => {
      try {
        const response = await fetch(themeManifestUrl(setId), {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(
            `Could not load ${setId} (${String(response.status)}).`,
          );
        }
        const body: unknown = await response.json();
        const parsed = parseThemeManifest(body);
        if (cancelled) return;
        setManifest(parsed);
        setLoading(false);
      } catch (caught) {
        if (cancelled || isAbortError(caught)) return;
        setManifest(null);
        setError(errorText(caught));
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [attempt, setId]);

  useEffect(() => {
    if (manifest === null || board.speech.length === 0) return;
    const timer = setTimeout(
      () => {
        setBoard((current) =>
          current.speech.length === 0 ? current : { ...current, speech: [] },
        );
      },
      speechClearMs(
        manifest.speech.holdMs,
        manifest.speech.gapMs,
        visibleSpeech(board.speech, manifest.speech.maxVisible).length,
      ),
    );
    return () => clearTimeout(timer);
  }, [board.speech, manifest]);

  const selected =
    selectedId === null
      ? null
      : (board.pieces.find((piece) => piece.id === selectedId) ?? null);

  return (
    <section
      className="theme-studio"
      data-testid="theme-studio"
      data-set-id={manifest?.set_id}
      style={manifest === null ? undefined : stageVars(manifest)}
    >
      <header className="theme-studio__header">
        <button type="button" className="btn" onClick={onBack}>
          Back to campaign
        </button>
        <h1 className="theme-studio__title">Piece studio</h1>
        <div className="theme-studio__controls">
          {THEME_SET_IDS.map((id) => (
            <button
              key={id}
              type="button"
              className={id === setId ? 'btn btn--primary' : 'btn'}
              data-testid={`theme-${id}`}
              aria-pressed={id === setId}
              onClick={() => {
                feed.stop();
                setSetId(id);
                setAttempt((current) => current + 1);
                setBoard(scriptedOpening());
                setSelectedId(null);
              }}
            >
              {themeLabel(id)}
            </button>
          ))}
          <button
            type="button"
            className="btn"
            data-testid="play-capture"
            onClick={() => feed.playCapture()}
          >
            Play capture
          </button>
          <button
            type="button"
            className="btn"
            data-testid="play-mutiny"
            onClick={() => feed.playMutiny()}
          >
            Play mutiny
          </button>
        </div>
      </header>
      <p className="theme-studio__caption">
        This board plays a scripted capture and a scripted mutiny so timing can
        be judged before the art exists.
      </p>
      {loading ? (
        <p className="theme-studio__status" data-testid="theme-loading">
          Loading theme…
        </p>
      ) : null}
      {error !== null ? (
        <p
          className="theme-studio__error"
          data-testid="theme-error"
          role="alert"
        >
          {error}
        </p>
      ) : null}
      <div className="theme-studio__layout">
        <div className="theme-studio__stage">
          {manifest !== null ? (
            <JuiceBoard
              manifest={manifest}
              state={board}
              selectedId={selectedId}
              onSelect={setSelectedId}
              reducedMotion={reducedMotion}
            />
          ) : (
            <div className="theme-studio__board-slot" />
          )}
        </div>
        <aside className="piece-inspector" data-testid="piece-inspector">
          {manifest === null || selected === null ? (
            <p>Select a piece on the board.</p>
          ) : (
            <PieceInspector manifest={manifest} piece={selected} />
          )}
        </aside>
      </div>
    </section>
  );
}

function PieceInspector({
  manifest,
  piece,
}: {
  readonly manifest: ThemeManifest;
  readonly piece: PresentationPiece;
}): JSX.Element {
  const theme = roleTheme(manifest, piece.role);
  const badge = theme.moods[piece.mood].badge;
  return (
    <>
      <h2>{theme.name}</h2>
      <p className="piece-inspector__tagline">{theme.tagline}</p>
      <dl className="piece-inspector__facts">
        <div>
          <dt>Mood</dt>
          <dd>{badge}</dd>
        </div>
        <div>
          <dt>Loyalty</dt>
          <dd>{piece.loyalty}</dd>
        </div>
        <div>
          <dt>Knowledge</dt>
          <dd>{piece.knowledge}</dd>
        </div>
      </dl>
    </>
  );
}

function stageVars(manifest: ThemeManifest): CSSProperties {
  return {
    '--studio-bg': manifest.stage.background,
    '--studio-ink': manifest.stage.ink,
    '--studio-bubble': manifest.stage.bubble,
    '--studio-bubble-ink': manifest.stage.bubbleInk,
  } as CSSProperties;
}

function scriptedOpening(): StudioBoardState {
  const opening = captureScript()[0];
  if (opening !== undefined && opening.type === 'snapshot') {
    return applyPresentation(EMPTY_STUDIO, opening);
  }
  return EMPTY_STUDIO;
}

function initialTheme(): ThemeSetId {
  const first = THEME_SET_IDS[0];
  if (first === undefined) {
    throw new Error('Theme set list is empty');
  }
  return first;
}

function themeLabel(setId: ThemeSetId): string {
  switch (setId) {
    case 'regimental_1776':
      return 'Regimental 1776';
    case 'classic_staunton':
      return 'Classic Staunton';
    default: {
      const neverId: never = setId;
      return neverId;
    }
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(readReducedMotion);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = (): void => setReduced(query.matches);
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);
  return reduced;
}

function readReducedMotion(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isAbortError(caught: unknown): boolean {
  return (
    typeof caught === 'object' &&
    caught !== null &&
    'name' in caught &&
    caught.name === 'AbortError'
  );
}

function errorText(caught: unknown): string {
  if (caught instanceof Error && caught.message.trim().length > 0) {
    return caught.message;
  }
  return 'The theme could not be loaded.';
}
