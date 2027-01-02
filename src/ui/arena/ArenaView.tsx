import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';

import type { ObservationPiece } from '../../orchestration/observation';
import {
  THEME_SET_IDS,
  themeDisplayName,
  type PresentationEvent,
  type PresentationPiece,
  type ThemeManifest,
  type ThemeSetId,
} from '../themeSlice/contract';
import { shellModalOpen } from '../shell/modalGuard';
import { CameraPad, LayoutDrawer } from './ArenaControls';
import { ArenaStage, PieceArt, type SpeechBubble } from './ArenaStage';
import { IconButton } from './ArenaWindow';
import {
  cameraForKey,
  leanCamera,
  type ArenaCamera,
  type Viewport,
} from './camera';
import { ChatWindow } from './ChatWindow';
import { environmentFor } from './environment';
import {
  activePrompt,
  armyStatus,
  foldArenaFeed,
  makeNameLookup,
  mergeChat,
  parseComposer,
  spokenAnchor,
  type ArenaPrompt,
  type ChatLine,
  type OrderOption,
  type Side,
  type Tone,
} from './model';
import { PromptCard } from './PromptCard';
import {
  dockWidth,
  loadSettings,
  saveSettings,
  updateChatWindow,
  updateFrame,
  type ArenaSettings,
  type Dock,
} from './settings';
import { StatusWindow } from './StatusWindow';

import './arena.css';

export interface SpokenLine {
  readonly key: string;
  readonly pieceId: string;
  readonly text: string;
  readonly tone: Tone;
  /** The move this line comments on, when it was played. */
  readonly san: string | null;
}

export interface ArenaViewProps {
  readonly subtitle: string;
  readonly phase: string;
  readonly ply: number;
  readonly busy: boolean;
  readonly side: Side;
  readonly pieces: readonly PresentationPiece[];
  readonly events: readonly PresentationEvent[];
  readonly roster: readonly ObservationPiece[];
  readonly names: ReadonlyMap<string, string>;
  readonly themeId: ThemeSetId;
  readonly themeChoices?: readonly ThemeSetId[];
  readonly manifest: ThemeManifest | null;
  readonly onTheme: (id: ThemeSetId) => void;
  readonly orders: readonly OrderOption[];
  readonly onOrder: (order: OrderOption) => void;
  readonly lastMove: readonly [string, string] | null;
  readonly pendingMove: readonly [string, string] | null;
  readonly checkSquare: string | null;
  readonly decision: ArenaPrompt | null;
  readonly notice: ArenaPrompt | null;
  readonly spoken: SpokenLine | null;
  readonly reducedMotion: boolean;
  readonly onClassic: () => void;
  readonly onExit?: () => void;
  /** Notes and spoken lines kept by the match, so a view switch keeps them. */
  readonly local?: readonly ChatLine[];
  readonly onLocal?: (lines: readonly ChatLine[]) => void;
}

function useWindowSize(): { width: number; height: number } {
  const read = () =>
    typeof window === 'undefined'
      ? { width: 1280, height: 800 }
      : { width: window.innerWidth, height: window.innerHeight };
  const [size, setSize] = useState(read);
  useEffect(() => {
    const update = (): void => {
      setSize(read());
    };
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
    };
  }, []);
  return size;
}

const NARROW = 900;

export function ArenaView(props: ArenaViewProps): JSX.Element {
  const { pieces, side, manifest, orders, spoken } = props;
  const [settings, setSettings] = useState<ArenaSettings>(loadSettings);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<OrderOption | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [ownLocal, setOwnLocal] = useState<readonly ChatLine[]>([]);
  const local = props.local ?? ownLocal;
  const localRef = useRef(local);
  localRef.current = local;
  const writeLocal = (next: readonly ChatLine[]): void => {
    localRef.current = next;
    if (props.onLocal === undefined) setOwnLocal(next);
    else props.onLocal(next);
  };
  const [bubble, setBubble] = useState<SpeechBubble | null>(null);
  const size = useWindowSize();
  const env = environmentFor(props.themeId);
  const narrow = size.width < NARROW;

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const nameOf = useMemo(
    () => makeNameLookup(props.names, manifest, side),
    [props.names, manifest, side],
  );
  const feed = useMemo(
    () =>
      foldArenaFeed({
        events: props.events,
        pieces,
        playerSide: side,
        nameOf,
        manifest,
      }),
    [props.events, pieces, side, nameOf, manifest],
  );
  const lines = useMemo(() => mergeChat(feed.lines, local), [feed, local]);
  const observed = useMemo(
    () => new Map(props.roster.map((r) => [r.id, r])),
    [props.roster],
  );

  const pushLocal = (
    line: Pick<ChatLine, 'channel' | 'speaker' | 'text' | 'pieceId' | 'tone'>,
    after = feed.length,
    ply = props.ply,
  ): void => {
    const prev = localRef.current;
    writeLocal(
      [...prev, { ...line, id: `l${String(prev.length)}`, ply, after }].sort(
        (a, b) => a.after - b.after,
      ),
    );
  };

  const heard = useRef<string | null>(null);
  useEffect(() => {
    if (spoken === null || heard.current === spoken.key) return;
    heard.current = spoken.key;
    if (localRef.current.some((line) => line.id === `spoken:${spoken.key}`)) {
      return;
    }
    const piece = pieces.find((q) => q.id === spoken.pieceId);
    if (piece?.side !== side) return;
    const anchor = spokenAnchor(props.events, piece.id, spoken.san);
    writeLocal(
      [
        ...localRef.current,
        {
          channel: 'ranks' as const,
          speaker: nameOf(piece),
          text: spoken.text,
          pieceId: piece.id,
          tone: spoken.tone,
          id: `spoken:${spoken.key}`,
          ply: anchor.ply ?? props.ply,
          after: anchor.after,
        },
      ].sort((a, b) => a.after - b.after),
    );
  }, [spoken?.key]);

  // Show the newest line spoken by one of our pieces over its head.
  const latest = [...lines].reverse().find((l) => l.channel === 'ranks');
  const latestId = latest?.id;
  const holdMs = Math.max(3500, manifest?.speech.holdMs ?? 0);
  useEffect(() => {
    if (latest === undefined || latest.pieceId === null) return;
    setBubble({ key: latest.id, pieceId: latest.pieceId, text: latest.text });
    const timer = window.setTimeout(() => {
      setBubble(null);
    }, holdMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [latestId]);

  const selected = pieces.find((q) => q.id === selectedId && q.onBoard);
  const legal = useMemo(
    () =>
      new Set(
        selected === undefined || confirming !== null
          ? []
          : orders.filter((o) => o.from === selected.square).map((o) => o.to),
      ),
    [orders, selected, confirming],
  );

  const issue = (order: OrderOption): void => {
    setConfirming(null);
    setSelectedId(null);
    props.onOrder(order);
  };
  const request = (order: OrderOption): void => {
    if (settings.prompts.confirmOrders) setConfirming(order);
    else issue(order);
  };

  const onSquare = (square: string | null): void => {
    if (confirming !== null) return;
    const matches =
      selected === undefined || square === null
        ? []
        : orders.filter((o) => o.from === selected.square && o.to === square);
    const order = matches.find((o) => o.san.includes('=Q')) ?? matches[0];
    if (order !== undefined) {
      request(order);
      return;
    }
    const hit = pieces.find((q) => q.onBoard && q.square === square);
    setSelectedId(hit === undefined || hit.id === selectedId ? null : hit.id);
  };

  const onSend = (text: string, chatId: string): string | null => {
    const result = parseComposer(text, orders);
    switch (result.kind) {
      case 'empty':
        return null;
      case 'rejected':
        return result.reason;
      case 'order':
        request(result.order);
        return null;
      case 'note': {
        pushLocal({
          channel: 'notes',
          speaker: 'You',
          text: result.text,
          pieceId: null,
          tone: 'neutral',
        });
        const chat = settings.chats.find((c) => c.id === chatId);
        if (chat !== undefined && !chat.channels.includes('notes')) {
          setSettings(
            updateChatWindow(settings, chatId, {
              channels: [...chat.channels, 'notes'],
            }),
          );
        }
        return null;
      }
      default: {
        const never: never = result;
        return never;
      }
    }
  };

  const confirmPrompt: ArenaPrompt | null =
    confirming === null
      ? null
      : {
          id: `confirm-${confirming.from}${confirming.to}`,
          tone: 'neutral',
          kicker: 'Confirm order',
          title: `Order ${confirming.san}?`,
          body: `Move from ${confirming.from} to ${confirming.to}. The piece may still refuse.`,
          quote: null,
          pieceId:
            pieces.find((q) => q.onBoard && q.square === confirming.from)?.id ??
            null,
          facts: [],
          optional: false,
          actions: [
            {
              id: 'go',
              label: 'Give the order',
              kind: 'primary',
              run: () => {
                issue(confirming);
              },
            },
            {
              id: 'cancel',
              label: 'Cancel',
              kind: 'plain',
              run: () => {
                setConfirming(null);
              },
            },
          ],
        };
  const prompt = activePrompt(
    props.decision ?? confirmPrompt,
    props.notice,
    settings.prompts.notices,
    dismissed,
  );
  const promptPiece = pieces.find((q) => q.id === prompt?.pieceId);

  const setCamera = (camera: ArenaCamera): void => {
    setSettings((prev) => ({ ...prev, camera }));
  };
  const focus =
    props.decision === null ? null : (props.pendingMove?.[0] ?? null);
  const lean = settings.followAction && !props.reducedMotion && focus !== null;
  const placement = settings.prompts.placement;
  const camera = useMemo(() => {
    if (!lean || focus === null) return settings.camera;
    const lift = { bottom: -0.1, top: 0.1, center: 0 }[placement];
    return leanCamera(settings.camera, focus, side, lift);
  }, [lean, focus, side, placement, settings.camera]);

  const left = narrow || hudHidden ? 0 : dockWidth(settings, 'left');
  const right = narrow || hudHidden ? 0 : dockWidth(settings, 'right');
  const view: Viewport = useMemo(
    () => ({
      width: size.width,
      height: narrow ? Math.round(size.height * 0.62) : size.height,
      insetLeft: left,
      insetRight: right,
    }),
    [size, narrow, left, right],
  );

  const onKey = useRef<(event: KeyboardEvent) => void>(() => undefined);
  onKey.current = (event) => {
    const el = event.target as HTMLElement;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (shellModalOpen()) return;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) return;
    if (event.key === 'Escape') {
      setConfirming(null);
      setSelectedId(null);
      setDrawer(false);
      return;
    }
    if (event.key.toLowerCase() === 'h') {
      setHudHidden((v) => !v);
      return;
    }
    if (settings.prompts.hotkeys && /^[1-9]$/.test(event.key) && !props.busy) {
      prompt?.actions[Number(event.key) - 1]?.run();
      return;
    }
    const next = cameraForKey(settings.camera, event.key);
    if (next !== null) setCamera(next);
  };
  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      onKey.current(event);
    };
    window.addEventListener('keydown', handler);
    return () => {
      window.removeEventListener('keydown', handler);
    };
  }, []);

  const windowsAt = (dock: Dock): ReactNode[] => {
    const out: ReactNode[] = [];
    if (settings.status.visible && settings.status.dock === dock) {
      out.push(
        <StatusWindow
          key="status"
          config={settings.status}
          onFrame={(patch) => {
            setSettings(updateFrame(settings, 'status', patch));
          }}
          pieces={pieces}
          roster={props.roster}
          fallen={feed.fallen}
          manifest={manifest}
          side={side}
          nameOf={nameOf}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />,
      );
    }
    for (const chat of settings.chats) {
      if (!chat.visible || chat.dock !== dock) continue;
      out.push(
        <ChatWindow
          key={chat.id}
          config={chat}
          prefs={settings.chat}
          lines={lines}
          onConfig={(patch) => {
            setSettings(updateChatWindow(settings, chat.id, patch));
          }}
          onSend={(text) => onSend(text, chat.id)}
          onFocusPiece={setSelectedId}
        />,
      );
    }
    return out;
  };

  const army = armyStatus(props.roster, pieces, side);
  const hidden = [
    { id: 'status', title: 'Status', visible: settings.status.visible },
    ...settings.chats,
  ].filter((w) => !w.visible);

  return (
    <div
      className="arena"
      data-narrow={narrow}
      data-reduced={props.reducedMotion}
      style={
        {
          '--arena-alpha': String(settings.opacity),
          '--arena-trim': env.trim,
          '--arena-ally': env.ally,
          '--arena-enemy': env.enemy,
          '--arena-glow': env.glow,
          '--dock-left': `${String(left)}px`,
          '--dock-right': `${String(right)}px`,
        } as CSSProperties
      }
    >
      <div
        className="arena__scene"
        style={narrow ? undefined : { height: view.height }}
      >
        <ArenaStage
          pieces={pieces}
          observed={observed}
          manifest={manifest}
          env={env}
          side={side}
          nameOf={nameOf}
          view={view}
          camera={camera}
          baseCamera={settings.camera}
          onCamera={setCamera}
          selectedId={selectedId}
          legal={legal}
          lastMove={props.lastMove}
          pendingMove={
            props.pendingMove ??
            (confirming === null ? null : [confirming.from, confirming.to])
          }
          checkSquare={props.checkSquare}
          beats={feed.beats}
          bubble={settings.bubbles && props.decision === null ? bubble : null}
          markers={settings.markers}
          coordinates={settings.coordinates}
          atmosphere={settings.atmosphere}
          reducedMotion={props.reducedMotion}
          onSquare={onSquare}
        />

        <header className="arena-top">
          <div className="arena-top__brand">
            <h1>The Kings and I</h1>
            <p>
              {env.name} · {props.subtitle}
            </p>
          </div>
          <div
            className="arena-score"
            aria-live="polite"
            data-busy={props.busy}
          >
            <span
              className="arena-score__side"
              data-own="true"
              title="Your pieces"
            >
              {army.standing}
            </span>
            <div>
              <small>Move {Math.max(1, Math.ceil(props.ply / 2))}</small>
              <strong>{props.phase}</strong>
            </div>
            <span
              className="arena-score__side"
              data-own="false"
              title="Enemy pieces"
            >
              {army.enemyStanding}
            </span>
          </div>
          <nav className="arena-top__nav" aria-label="Arena controls">
            <select
              aria-label="World"
              value={props.themeId}
              onChange={(event) => {
                const id = THEME_SET_IDS.find((t) => t === event.target.value);
                if (id !== undefined) props.onTheme(id);
              }}
            >
              {(props.themeChoices ?? THEME_SET_IDS).map((id) => (
                <option key={id} value={id}>
                  {themeDisplayName(id)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="arena-btn"
              aria-expanded={drawer}
              onClick={() => {
                setDrawer(!drawer);
                setHudHidden(false);
              }}
            >
              Layout
            </button>
            <IconButton
              label={hudHidden ? 'Show interface (H)' : 'Hide interface (H)'}
              glyph="◉"
              pressed={hudHidden}
              onClick={() => {
                setHudHidden(!hudHidden);
              }}
            />
            <button
              type="button"
              className="arena-btn"
              onClick={props.onClassic}
            >
              Classic view
            </button>
            {props.onExit === undefined ? null : (
              <button
                type="button"
                className="arena-btn"
                onClick={props.onExit}
              >
                Leave
              </button>
            )}
          </nav>
        </header>

        {hudHidden ? null : (
          <CameraPad camera={settings.camera} onCamera={setCamera} />
        )}
      </div>

      {prompt === null || (hudHidden && prompt.optional) ? null : (
        <PromptCard
          prompt={prompt}
          prefs={settings.prompts}
          busy={props.busy}
          portrait={
            promptPiece === undefined ? null : (
              <PieceArt piece={promptPiece} manifest={manifest} />
            )
          }
          onDismiss={() => {
            setDismissed(prompt.id);
          }}
        />
      )}

      {hudHidden ? null : (
        <div className="arena-hud">
          <div className="arena-dock" data-side="left">
            {windowsAt('left')}
          </div>
          <div className="arena-dock" data-side="right">
            {windowsAt('right')}
          </div>
          {windowsAt('float')}
          {hidden.length > 0 ? (
            <div className="arena-tray">
              {hidden.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className="arena-chip"
                  onClick={() => {
                    setSettings(updateFrame(settings, w.id, { visible: true }));
                  }}
                >
                  Show {w.title}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      )}

      {drawer ? (
        <LayoutDrawer
          settings={settings}
          onChange={setSettings}
          onClose={() => {
            setDrawer(false);
          }}
        />
      ) : null}
    </div>
  );
}
