import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import type { ObservationPiece } from '../../orchestration/observation';
import {
  resolveClipFrameUrl,
  resolveThemeAssetUrl,
  type ClipId,
  type PieceRoleName,
  type PresentationPiece,
  type ThemeManifest,
} from '../themeSlice/contract';
import {
  clipDurationMs,
  clipFps,
  clipFrameCount,
  manifestHasClips,
  selectBeatClips,
  selectEnterClips,
  type ClipChoice,
} from './clips';
import {
  approachCamera,
  createProjection,
  depthOf,
  nudgeCamera,
  pickSquare,
  project,
  squareCenter,
  squareCorners,
  type ArenaCamera,
  type Point,
  type Projection,
  type Viewport,
} from './camera';
import { makeMotes, placeProps, type ArenaEnvironment } from './environment';
import {
  bandLevel,
  showMarker,
  themeOf,
  type ArenaBeat,
  type NameLookup,
  type Side,
} from './model';
import { paintAtmosphere, paintScenery } from './scenery';
import type { MarkerMode } from './settings';

const ROLE_HEIGHT: Readonly<Record<PieceRoleName, number>> = {
  King: 1.7,
  Queen: 1.6,
  Rook: 1.4,
  Bishop: 1.45,
  Knight: 1.45,
  Pawn: 1.2,
};

const ROLE_GLYPH: Readonly<Record<PieceRoleName, string>> = {
  King: '♚',
  Queen: '♛',
  Rook: '♜',
  Bishop: '♝',
  Knight: '♞',
  Pawn: '♟',
};

export function PieceArt({
  piece,
  manifest,
  clip = null,
  frame = 0,
}: {
  readonly piece: PresentationPiece;
  readonly manifest: ThemeManifest | null;
  readonly clip?: ClipId | null;
  readonly frame?: number;
}): JSX.Element {
  const asset = themeOf(manifest, piece.role)?.moods[piece.mood].asset ?? '';
  const still =
    manifest === null || asset === ''
      ? ''
      : resolveThemeAssetUrl(manifest.set_id, asset, piece.side);
  const clipSrc =
    manifest !== null && clip !== null && manifestHasClips(manifest)
      ? resolveClipFrameUrl(
          manifest.set_id,
          piece.side,
          piece.role,
          clip,
          frame,
        )
      : '';
  const src = clipSrc === '' ? still : clipSrc;
  const [failed, setFailed] = useState<string | null>(null);
  const shown = failed === clipSrc && clipSrc !== '' ? still : src;
  if (shown === '' || failed === shown) {
    return (
      <span className="arena-glyph" data-side={piece.side} aria-hidden="true">
        {ROLE_GLYPH[piece.role]}
      </span>
    );
  }
  return (
    <img
      src={shown}
      alt=""
      draggable={false}
      data-clip={clipSrc !== '' && failed !== clipSrc ? clip : undefined}
      data-still={clipSrc === '' || failed === clipSrc ? 'true' : undefined}
      onError={() => {
        setFailed(shown);
      }}
    />
  );
}

export interface SpeechBubble {
  readonly key: string;
  readonly pieceId: string;
  readonly text: string;
}

export interface ArenaStageProps {
  readonly pieces: readonly PresentationPiece[];
  readonly observed: ReadonlyMap<string, ObservationPiece>;
  readonly manifest: ThemeManifest | null;
  readonly env: ArenaEnvironment;
  readonly side: Side;
  readonly nameOf: NameLookup;
  readonly view: Viewport;
  readonly camera: ArenaCamera;
  /** Saved camera. Wheel and drag adjust this, not a temporary lean. */
  readonly baseCamera: ArenaCamera;
  readonly onCamera: (camera: ArenaCamera) => void;
  readonly selectedId: string | null;
  readonly legal: ReadonlySet<string>;
  readonly lastMove: readonly [string, string] | null;
  readonly pendingMove: readonly [string, string] | null;
  readonly checkSquare: string | null;
  readonly beats: readonly ArenaBeat[];
  readonly bubble: SpeechBubble | null;
  readonly markers: MarkerMode;
  readonly coordinates: boolean;
  readonly atmosphere: boolean;
  readonly reducedMotion: boolean;
  readonly onSquare: (square: string | null) => void;
}

function useEasedCamera(target: ArenaCamera, instant: boolean): ArenaCamera {
  const [shown, setShown] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    if (instant) {
      current.current = target;
      setShown(target);
      return;
    }
    let frame = 0;
    const tick = (): void => {
      current.current = approachCamera(current.current, target, 0.18);
      setShown(current.current);
      if (current.current !== target) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [target, instant]);
  return shown;
}

function fitCanvas(
  canvas: HTMLCanvasElement | null,
  view: Viewport,
): CanvasRenderingContext2D | null {
  if (canvas === null) return null;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(view.width * ratio);
  const h = Math.round(view.height * ratio);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
  return ctx;
}

function points(list: readonly Point[]): string {
  return list.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
}

function screenOf(p: Projection, square: string, side: Side): Point {
  const c = squareCenter(square, side);
  return project(p, c.x, 0, c.z);
}

function Arrow({
  p,
  side,
  move,
  kind,
}: {
  readonly p: Projection;
  readonly side: Side;
  readonly move: readonly [string, string];
  readonly kind: string;
}): JSX.Element {
  const a = screenOf(p, move[0], side);
  const b = screenOf(p, move[1], side);
  const lift = p.scale * 0.9;
  return (
    <path
      className={`arena-arrow arena-arrow--${kind}`}
      d={`M${String(a.x)},${String(a.y)} Q${String((a.x + b.x) / 2)},${String((a.y + b.y) / 2 - lift)} ${String(b.x)},${String(b.y)}`}
      strokeWidth={Math.max(3, p.scale * 0.09)}
    />
  );
}

interface Placed {
  readonly piece: PresentationPiece;
  readonly square: string;
  readonly x: number;
  readonly y: number;
  readonly depth: number;
  readonly height: number;
}

function placeAll(
  pieces: readonly PresentationPiece[],
  p: Projection,
  side: Side,
  held: ReadonlySet<string>,
): Placed[] {
  return pieces
    .filter((piece) => piece.onBoard || held.has(piece.id))
    .map((piece) => {
      const c = squareCenter(piece.square, side);
      const s = project(p, c.x, 0, c.z);
      return {
        piece,
        square: piece.square,
        x: s.x,
        y: s.y,
        depth: depthOf(p, c.x, c.z),
        height: ROLE_HEIGHT[piece.role] * p.scale,
      };
    });
}

function Marker({ observed }: { readonly observed: ObservationPiece }) {
  return (
    <span className="arena-marker" aria-hidden="true">
      {[observed.trust, observed.morale].map((word, i) => {
        const { level, tone } = bandLevel(word);
        return (
          <span key={i === 0 ? 'trust' : 'morale'} data-tone={tone}>
            <i style={{ width: `${String((level / 3) * 100)}%` }} />
          </span>
        );
      })}
    </span>
  );
}

const useBeforePaint =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Walk a piece from its previous square. The 520 ms hop is gone. */
function useTravel(
  square: string,
  x: number,
  y: number,
  p: Projection,
  side: Side,
  delay: number,
  enabled: boolean,
  duration: number,
) {
  const ref = useRef<HTMLDivElement | null>(null);
  const last = useRef(square);
  useBeforePaint(() => {
    const from = last.current;
    last.current = square;
    const el = ref.current;
    if (from === square || el === null || !enabled) return;
    const a = screenOf(p, from, side);
    const dx = a.x - x;
    const dy = a.y - y;
    el.animate(
      [
        { transform: `translate(${String(dx)}px,${String(dy)}px)` },
        { transform: 'translate(0,0)' },
      ],
      { duration, delay, easing: 'linear', fill: 'backwards' },
    );
  }, [square]);
  return ref;
}

function useClipFrame(
  clip: ClipId | null,
  fps: number,
  frames: number,
  play: boolean,
): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!play || clip === null) {
      setFrame(0);
      return;
    }
    setFrame(0);
    const step = Math.max(1, Math.round(1000 / fps));
    const timer = window.setInterval(() => {
      setFrame((current) => (current + 1 < frames ? current + 1 : current));
    }, step);
    return () => {
      window.clearInterval(timer);
    };
  }, [clip, fps, frames, play]);
  return frame;
}

interface PieceViewProps {
  readonly placed: Placed;
  readonly stage: ArenaStageProps;
  readonly p: Projection;
  readonly hovered: boolean;
  readonly delay: number;
  readonly fresh: ArenaBeat | undefined;
  readonly choice: ClipChoice | undefined;
  readonly mutiny: ArenaBeat['kind'] | undefined;
}

function PieceView({
  placed,
  stage,
  p,
  hovered,
  delay,
  fresh,
  choice,
  mutiny,
}: PieceViewProps) {
  const { piece, x, y, height } = placed;
  const duration = clipDurationMs(stage.manifest);
  const ref = useTravel(
    piece.square,
    x,
    y,
    p,
    stage.side,
    delay,
    !stage.reducedMotion,
    duration,
  );
  const requested =
    !stage.reducedMotion && choice?.kind === 'clip' ? choice.clip : null;
  const [clipDone, setClipDone] = useState(false);
  useEffect(() => {
    setClipDone(false);
    if (requested === null) return;
    const timer = window.setTimeout(() => {
      setClipDone(true);
    }, duration);
    return () => {
      window.clearTimeout(timer);
    };
  }, [requested, duration, fresh?.key, piece.id]);
  const clip = clipDone ? null : requested;
  const frame = useClipFrame(
    clip,
    clipFps(stage.manifest),
    clipFrameCount(stage.manifest),
    clip !== null,
  );
  const refuseFallback =
    fresh?.kind === 'refuse' && (stage.reducedMotion || requested === null);
  const own = piece.side === stage.side;
  const observed = own ? stage.observed.get(piece.id) : undefined;
  const selected = stage.selectedId === piece.id;
  const target = stage.legal.has(piece.square);
  const name = stage.nameOf(piece);
  const label =
    observed === undefined
      ? `${name} on ${piece.square}`
      : `${name}, ${piece.role} on ${piece.square}, ${observed.trust} trust, ${observed.morale} morale`;
  return (
    <div
      className="arena-piece"
      data-own={own}
      data-selected={selected}
      data-target={target}
      data-hover={hovered}
      data-mood={own ? piece.mood : 'idle'}
      data-clip={clip ?? undefined}
      data-mutiny={mutiny}
      style={
        {
          transform: `translate(${String(x)}px,${String(y)}px)`,
          zIndex: 100 + Math.round(placed.depth * 20),
          '--h': `${String(height)}px`,
          '--u': `${String(p.scale)}px`,
          '--squash': String(p.sinPitch),
          '--sway': `${String((x % 7) * -0.4)}s`,
        } as CSSProperties
      }
    >
      <div ref={ref} className="arena-piece__body">
        <span className="arena-piece__shadow" />
        <span className="arena-piece__ring" />
        <button
          type="button"
          className="arena-piece__hit"
          aria-label={label}
          aria-pressed={selected}
          data-square={piece.square}
          tabIndex={own || target ? 0 : -1}
          onClick={(event) => {
            // Pointer clicks are resolved by the stage; this is keyboard only.
            if (event.detail === 0) stage.onSquare(piece.square);
          }}
        >
          <span
            key={fresh?.kind === 'refuse' ? fresh.key : (clip ?? 'art')}
            className="arena-piece__art"
            data-shake={refuseFallback}
          >
            <PieceArt
              piece={own ? piece : { ...piece, mood: 'idle' }}
              manifest={stage.manifest}
              clip={clip}
              frame={frame}
            />
          </span>
        </button>
        {observed !== undefined &&
        showMarker(stage.markers, observed, piece.mood, selected || hovered) ? (
          <Marker observed={observed} />
        ) : null}
      </div>
    </div>
  );
}

function Burst({
  beat,
  p,
  side,
  delay,
}: {
  readonly beat: ArenaBeat;
  readonly p: Projection;
  readonly side: Side;
  readonly delay: number;
}) {
  const c = screenOf(p, beat.to, side);
  return (
    <div
      className="arena-burst"
      data-kind={beat.kind}
      style={
        {
          left: c.x,
          top: c.y,
          '--u': `${String(p.scale)}px`,
          '--delay': `${String(delay)}ms`,
        } as CSSProperties
      }
    >
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} style={{ '--a': `${String(i * 30)}deg` } as CSSProperties} />
      ))}
    </div>
  );
}

/** Beats that arrived since the previous render, held briefly for effects. */
function useFreshBeats(beats: readonly ArenaBeat[]): readonly ArenaBeat[] {
  const seen = useRef(beats.length);
  const [fresh, setFresh] = useState<readonly ArenaBeat[]>([]);
  const pending =
    beats.length > seen.current ? beats.slice(seen.current) : null;
  useEffect(() => {
    if (beats.length === seen.current) return;
    const added = beats.slice(seen.current);
    seen.current = beats.length;
    setFresh(added.length > 8 ? [] : added);
    const timer = window.setTimeout(() => {
      setFresh([]);
    }, 2200);
    return () => {
      window.clearTimeout(timer);
    };
  }, [beats.length]);
  return pending !== null && pending.length <= 8 ? pending : fresh;
}

function travelDelay(fresh: readonly ArenaBeat[], id: string): number {
  const movers = fresh.filter((b) => b.kind === 'move').map((b) => b.pieceId);
  return Math.max(0, movers.indexOf(id)) * 650;
}

interface Drag {
  readonly x: number;
  readonly y: number;
  readonly start: ArenaCamera;
  readonly pan: boolean;
  readonly from: string | null;
  moved: boolean;
}

export function ArenaStage(props: ArenaStageProps): JSX.Element {
  const { view, env, side, camera, legal } = props;
  const shown = useEasedCamera(camera, props.reducedMotion);
  const p = useMemo(() => createProjection(shown, view), [shown, view]);
  const back = useRef<HTMLCanvasElement | null>(null);
  const front = useRef<HTMLCanvasElement | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  const live = useRef({ p, props });
  live.current = { p, props };
  const drag = useRef<Drag | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const fresh = useFreshBeats(props.beats);
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    if (props.reducedMotion) {
      setEntered(true);
      return;
    }
    setEntered(false);
    const timer = window.setTimeout(() => {
      setEntered(true);
    }, clipDurationMs(props.manifest));
    return () => {
      window.clearTimeout(timer);
    };
  }, [props.manifest, props.reducedMotion]);
  const choices = useMemo(() => {
    const map = new Map<string, ClipChoice>();
    if (!entered) {
      for (const choice of selectEnterClips(
        props.pieces.filter((piece) => piece.onBoard).map((piece) => piece.id),
        props.reducedMotion,
      )) {
        map.set(choice.pieceId, choice);
      }
      return map;
    }
    for (const beat of fresh) {
      for (const choice of selectBeatClips(
        beat,
        props.reducedMotion,
        props.manifest?.set_id,
      )) {
        map.set(choice.pieceId, choice);
      }
    }
    return map;
  }, [entered, fresh, props.manifest, props.pieces, props.reducedMotion]);
  const held = useMemo(() => {
    const ids = new Set<string>();
    for (const choice of choices.values()) {
      if (
        choice.kind === 'clip' &&
        (choice.clip === 'capture_victim' ||
          choice.clip === 'tip' ||
          choice.clip === 'desert')
      ) {
        ids.add(choice.pieceId);
      }
    }
    return ids;
  }, [choices]);
  const placed = placeAll(props.pieces, p, side, held);
  const motes = useMemo(() => makeMotes(70, 21), []);

  useEffect(() => {
    const ctx = fitCanvas(back.current, view);
    if (ctx !== null) paintScenery(ctx, p, env, view, side, props.coordinates);
  }, [p, env, view, side, props.coordinates]);

  useEffect(() => {
    if (!props.atmosphere) return;
    const ctx = fitCanvas(front.current, view);
    if (ctx === null) return;
    const scenery = placeProps(env);
    let frame = 0;
    let lastPaint = -100;
    const tick = (now: number): void => {
      if (now - lastPaint > 33) {
        lastPaint = now;
        paintAtmosphere(
          ctx,
          live.current.p,
          env,
          view,
          motes,
          scenery,
          now / 1000,
        );
      }
      if (!props.reducedMotion) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [env, view, motes, props.atmosphere, props.reducedMotion]);

  useEffect(() => {
    const el = root.current;
    if (el === null) return;
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();
      const { baseCamera, onCamera } = live.current.props;
      onCamera(
        nudgeCamera(baseCamera, { zoom: event.deltaY > 0 ? -0.06 : 0.06 }),
      );
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
    };
  }, []);

  const pick = (event: ReactPointerEvent): string | null => {
    const rect = event.currentTarget.getBoundingClientRect();
    return pickSquare(
      p,
      side,
      { x: event.clientX - rect.left, y: event.clientY - rect.top },
      placed,
      legal,
    );
  };

  const onDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if ((event.target as HTMLElement).closest('.arena-square') !== null) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      start: props.baseCamera,
      pan: event.shiftKey || event.button === 2,
      from: pick(event),
      moved: false,
    };
  };

  const onMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (d === null) {
      setHover(pick(event));
      return;
    }
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 8) return;
    d.moved = true;
    setHover(null);
    props.onCamera(
      nudgeCamera(
        d.start,
        d.pan
          ? { panX: dx / view.width, panY: dy / view.height }
          : { yaw: -dx * 0.12, pitch: dy * 0.1 },
      ),
    );
  };

  const onUp = (): void => {
    const d = drag.current;
    drag.current = null;
    if (d !== null && !d.moved && !d.pan) props.onSquare(d.from);
  };

  const selected = placed.find((q) => q.piece.id === props.selectedId);
  const speaker =
    props.bubble === null
      ? undefined
      : placed.find((q) => q.piece.id === props.bubble?.pieceId);
  const occupied = new Set(placed.map((q) => q.square));
  const tile = (square: string, kind: string, inset = 0) => (
    <polygon
      key={`${kind}-${square}`}
      className={`arena-tile arena-tile--${kind}`}
      data-square={square}
      points={points(squareCorners(p, square, side, inset))}
    />
  );
  const impact = fresh.find((b) => b.kind === 'capture');

  return (
    <div
      ref={root}
      className="arena-stage"
      data-testid="arena-stage"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onPointerLeave={() => {
        setHover(null);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
    >
      <div
        className="arena-stage__world"
        ref={(el) => {
          if (el === null || impact === undefined || props.reducedMotion)
            return;
          if (el.dataset['shook'] === impact.key) return;
          el.dataset['shook'] = impact.key;
          el.animate(
            [
              { transform: 'translate(0,0)' },
              { transform: 'translate(-6px,3px)' },
              { transform: 'translate(5px,-3px)' },
              { transform: 'translate(0,0)' },
            ],
            { duration: 260, delay: 420 + travelDelay(fresh, impact.pieceId) },
          );
        }}
      >
        <canvas ref={back} className="arena-stage__canvas" aria-hidden="true" />
        <svg
          className="arena-stage__tiles"
          width={view.width}
          height={view.height}
          aria-hidden="true"
        >
          {props.lastMove?.map((sq, i) => tile(sq, i === 0 ? 'from' : 'last'))}
          {props.checkSquare === null ? null : tile(props.checkSquare, 'check')}
          {hover === null ? null : tile(hover, 'hover')}
          {selected === undefined ? null : tile(selected.square, 'selected')}
          {[...legal]
            .filter((sq) => occupied.has(sq))
            .map((sq) => tile(sq, 'capture', 0.04))}
          {props.pendingMove === null
            ? null
            : tile(props.pendingMove[1], 'pending')}
        </svg>
        {[...legal]
          .filter((sq) => !occupied.has(sq))
          .map((sq) => {
            const at = screenOf(p, sq, side);
            return (
              <button
                key={sq}
                type="button"
                className="arena-square"
                aria-label={`Move to ${sq}`}
                style={{ left: at.x, top: at.y }}
                onClick={() => {
                  props.onSquare(sq);
                }}
              />
            );
          })}
        <div className="arena-stage__pieces" role="group" aria-label="Board">
          {placed.map((q) => (
            <PieceView
              key={q.piece.id}
              placed={q}
              stage={props}
              p={p}
              hovered={hover === q.square}
              delay={travelDelay(fresh, q.piece.id)}
              fresh={fresh.find(
                (b) =>
                  (b.pieceId === q.piece.id || b.victimId === q.piece.id) &&
                  (b.kind === 'refuse' || b.kind === 'capture'),
              )}
              choice={choices.get(q.piece.id)}
              mutiny={
                fresh.find(
                  (b) =>
                    b.pieceId === q.piece.id &&
                    (b.kind === 'shiver' ||
                      b.kind === 'back_turn' ||
                      b.kind === 'refuse' ||
                      b.kind === 'desert'),
                )?.kind
              }
            />
          ))}
        </div>
        <svg
          className="arena-stage__arrows"
          width={view.width}
          height={view.height}
          aria-hidden="true"
        >
          {/* Drawn over the pieces so a tall figure never hides a target. */}
          {[...legal]
            .filter((sq) => !occupied.has(sq))
            .map((sq) => tile(sq, 'legal', 0.28))}
          {props.pendingMove === null ? null : (
            <Arrow p={p} side={side} move={props.pendingMove} kind="pending" />
          )}
          {selected !== undefined && hover !== null && legal.has(hover) ? (
            <Arrow
              p={p}
              side={side}
              move={[selected.square, hover]}
              kind="aim"
            />
          ) : null}
        </svg>
        {props.reducedMotion
          ? null
          : fresh
              .filter((b) => b.kind === 'capture' || b.kind === 'desert')
              .map((b) => (
                <Burst
                  key={b.key}
                  beat={b}
                  p={p}
                  side={side}
                  delay={
                    b.kind === 'capture'
                      ? 420 + travelDelay(fresh, b.pieceId)
                      : 0
                  }
                />
              ))}
      </div>
      {props.atmosphere ? (
        <canvas
          ref={front}
          className="arena-stage__canvas arena-stage__air"
          aria-hidden="true"
        />
      ) : null}
      <div className="arena-stage__vignette" />
      {placed
        .filter((q) => q.square === hover || q === selected)
        .map((q) => {
          const mood =
            q.piece.side === side && q.piece.mood !== 'idle'
              ? themeOf(props.manifest, q.piece.role)?.moods[q.piece.mood].badge
              : undefined;
          return (
            <span
              key={q.piece.id}
              className="arena-piece__tag"
              data-own={q.piece.side === side}
              style={{ left: q.x, top: q.y + p.scale * 0.25 }}
            >
              {props.nameOf(q.piece)}
              {mood === undefined ? '' : ` · ${mood}`}
            </span>
          );
        })}
      {speaker !== undefined && props.bubble !== null ? (
        <div
          key={props.bubble.key}
          className="arena-bubble"
          style={{
            left: Math.min(view.width - 140, Math.max(140, speaker.x)),
            top: Math.max(170, speaker.y - speaker.height - 34),
          }}
        >
          <strong>{props.nameOf(speaker.piece)}</strong>
          {props.bubble.text}
        </div>
      ) : null}
    </div>
  );
}
