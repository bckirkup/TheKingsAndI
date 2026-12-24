import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { motion } from 'motion/react';

import { PieceToken } from './PieceToken';
import {
  isShivering,
  isTurnedAway,
  quipById,
  roleTheme,
  speechStartDelay,
  visibleSpeech,
  type Lunge,
  type MutinyPhase,
  type PresentationPiece,
  type StudioBoardState,
  type ThemeManifest,
} from './contract';
import {
  ghostShift,
  lungeOffset,
  particleOffset,
  placeBubble,
  separateBubbles,
  speechOnBoard,
  squareOrigin,
} from './layout';

import './themeSlice.css';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = [8, 7, 6, 5, 4, 3, 2, 1] as const;
const PARTICLE_INDEXES = [0, 1, 2, 3, 4, 5, 6, 7] as const;
const BUBBLE_WIDTH_PX = 196;
const BUBBLE_HEIGHT_PX = 96;
const UNMEASURED_BOARD_PX = 560;

export interface JuiceBoardProps {
  readonly manifest: ThemeManifest;
  readonly state: StudioBoardState;
  readonly selectedId: string | null;
  readonly onSelect: (pieceId: string) => void;
  readonly reducedMotion: boolean;
  /** Live matches dock lines under the board; a full army leaves no clear square. */
  readonly speechDock?: 'auto' | 'below';
  readonly showGhosts?: boolean;
}

export function JuiceBoard({
  manifest,
  state,
  selectedId,
  onSelect,
  reducedMotion,
  speechDock = 'auto',
  showGhosts = true,
}: JuiceBoardProps): JSX.Element {
  const [boardPx, setBoardPx] = useState(UNMEASURED_BOARD_PX);
  const onResize = useCallback((width: number) => {
    setBoardPx((current) => (current === width ? current : width));
  }, []);
  const pieces = drawOrder(
    showGhosts ? state.pieces : state.pieces.filter((piece) => piece.onBoard),
  );
  const bubbles = placedSpeech(state, manifest, boardPx);
  const delays = useSpeechDelays(bubbles, manifest.speech.gapMs);
  const linesOnBoard =
    speechDock !== 'below' && speechOnBoard(boardPx, BUBBLE_WIDTH_PX);

  return (
    <div
      className="juice-board-skin"
      style={
        {
          '--studio-ink': manifest.stage.ink,
          '--studio-bubble': manifest.stage.bubble,
          '--studio-bubble-ink': manifest.stage.bubbleInk,
        } as CSSProperties
      }
    >
      <ShakeSurface
        shakeToken={state.shakeToken}
        amplitudePx={manifest.animation_presets.screen_shake.amplitudePx}
        periodMs={manifest.animation_presets.screen_shake.periodMs}
        reducedMotion={reducedMotion}
        onResize={onResize}
      >
        <div className="juice-squares" aria-hidden="true">
          {RANKS.map((rank) =>
            FILES.map((file, fileIndex) => {
              const light = (fileIndex + rank) % 2 === 0;
              return (
                <div
                  key={`${file}${rank}`}
                  className="juice-square"
                  style={{
                    background: light
                      ? manifest.stage.boardLight
                      : manifest.stage.boardDark,
                  }}
                />
              );
            }),
          )}
        </div>
        {pieces.map((piece) => (
          <AnimatedPiece
            key={
              state.lunge?.pieceId === piece.id
                ? `${piece.id}:${state.shakeToken}`
                : piece.id
            }
            piece={piece}
            manifest={manifest}
            boardPx={boardPx}
            selected={selectedId === piece.id}
            reducedMotion={reducedMotion}
            lunge={state.lunge}
            phase={state.mutinyPhase[piece.id]}
            onSelect={onSelect}
          />
        ))}
        {state.lunge !== null && !reducedMotion ? (
          <ParticleBurst
            lunge={state.lunge}
            boardPx={boardPx}
            spreadPx={manifest.animation_presets.particle_burst.amplitudePx}
            periodMs={manifest.animation_presets.particle_burst.periodMs}
          />
        ) : null}
        {linesOnBoard
          ? bubbles.map((bubble) => (
              <SpeechBubble
                key={bubble.key}
                bubble={bubble}
                holdMs={manifest.speech.holdMs}
                delayMs={delays.get(bubble.key) ?? 0}
                docked={false}
              />
            ))
          : null}
      </ShakeSurface>
      {linesOnBoard ? null : (
        <div className="speech-stack" data-testid="speech-stack">
          {bubbles.map((bubble) => (
            <SpeechBubble
              key={bubble.key}
              bubble={bubble}
              holdMs={manifest.speech.holdMs}
              delayMs={delays.get(bubble.key) ?? 0}
              docked
            />
          ))}
        </div>
      )}
    </div>
  );
}

function SpeechBubble({
  bubble,
  holdMs,
  delayMs,
  docked,
}: {
  readonly bubble: PlacedBubble;
  readonly holdMs: number;
  readonly delayMs: number;
  readonly docked: boolean;
}): JSX.Element {
  return (
    <p
      className={
        docked ? 'speech-bubble speech-bubble--docked' : 'speech-bubble'
      }
      data-testid="speech-bubble"
      data-piece-id={bubble.pieceId}
      style={
        docked
          ? bubbleStyle(0, 0, holdMs, delayMs, true)
          : bubbleStyle(bubble.leftPx, bubble.topPx, holdMs, delayMs, false)
      }
    >
      {bubble.text}
    </p>
  );
}

function ShakeSurface({
  shakeToken,
  amplitudePx,
  periodMs,
  reducedMotion,
  onResize,
  children,
}: {
  readonly shakeToken: number;
  readonly amplitudePx: number;
  readonly periodMs: number;
  readonly reducedMotion: boolean;
  readonly onResize: (width: number) => void;
  readonly children: ReactNode;
}): JSX.Element {
  const boardRef = useRef<HTMLDivElement>(null);
  const shake = useMemo(() => {
    if (reducedMotion || shakeToken === 0) {
      return {
        animate: { x: 0 },
        transition: { duration: 0 },
      };
    }
    return {
      animate: { x: [0, amplitudePx, -amplitudePx, 0] },
      transition: { duration: periodMs / 1000, ease: 'easeInOut' as const },
    };
  }, [amplitudePx, periodMs, reducedMotion, shakeToken]);

  useLayoutEffect(() => {
    const node = boardRef.current;
    if (node === null) return;
    const measure = (): void => {
      const width = node.clientWidth;
      if (width > 0) onResize(width);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(node);
    return () => observer.disconnect();
  }, [onResize]);

  return (
    <motion.div
      ref={boardRef}
      className="juice-board"
      data-testid="juice-board"
      initial={{ x: 0 }}
      animate={shake.animate}
      transition={shake.transition}
    >
      {children}
    </motion.div>
  );
}

function AnimatedPiece({
  piece,
  manifest,
  boardPx,
  selected,
  reducedMotion,
  lunge,
  phase,
  onSelect,
}: {
  readonly piece: PresentationPiece;
  readonly manifest: ThemeManifest;
  readonly boardPx: number;
  readonly selected: boolean;
  readonly reducedMotion: boolean;
  readonly lunge: Lunge | null;
  readonly phase: MutinyPhase | undefined;
  readonly onSelect: (pieceId: string) => void;
}): JSX.Element | null {
  const frame = squareOrigin(piece.square, boardPx);
  const theme = roleTheme(manifest, piece.role);
  const visual = theme.moods[piece.mood];
  const activeLunge =
    lunge !== null && lunge.pieceId === piece.id ? lunge : null;
  const motionProps = useMemo(
    () =>
      pieceMotion({
        pieceId: piece.id,
        reducedMotion,
        lunge: activeLunge,
        phase,
        presets: manifest.animation_presets,
      }),
    [activeLunge, manifest.animation_presets, phase, piece.id, reducedMotion],
  );
  if (frame === null) return null;
  const nudge = ghostShift(piece.onBoard, frame.leftPx, frame.sizePx, boardPx);
  const className = piece.onBoard
    ? 'juice-piece'
    : 'juice-piece juice-piece--ghost';
  return (
    <motion.button
      type="button"
      className={className}
      data-piece-id={piece.id}
      data-selected={selected ? 'true' : undefined}
      aria-pressed={selected}
      aria-label={`${theme.name}, ${piece.side === 'w' ? 'White' : 'Black'}, ${visual.badge}`}
      style={{
        left: frame.leftPx + nudge,
        top: frame.topPx,
        width: frame.sizePx,
        height: frame.sizePx,
      }}
      initial={motionProps.initial}
      animate={motionProps.animate}
      transition={motionProps.transition}
      onClick={() => onSelect(piece.id)}
    >
      <PieceToken
        pieceId={piece.id}
        role={piece.role}
        mood={piece.mood}
        color={visual.color}
        badge={visual.badge}
        onBoard={piece.onBoard}
        side={piece.side}
        asset={visual.asset}
        setId={manifest.set_id}
      />
    </motion.button>
  );
}

function ParticleBurst({
  lunge,
  boardPx,
  spreadPx,
  periodMs,
}: {
  readonly lunge: Lunge;
  readonly boardPx: number;
  readonly spreadPx: number;
  readonly periodMs: number;
}): JSX.Element | null {
  const frame = squareOrigin(lunge.to, boardPx);
  const transition = useMemo(
    () => ({ duration: periodMs / 1000, ease: 'easeOut' as const }),
    [periodMs],
  );
  if (frame === null) return null;
  const originX = frame.leftPx + frame.sizePx / 2;
  const originY = frame.topPx + frame.sizePx / 2;
  return (
    <>
      {PARTICLE_INDEXES.map((index) => {
        const offset = particleOffset(index, spreadPx);
        return (
          <motion.span
            key={index}
            className="juice-particle"
            data-testid="particle"
            style={{ left: originX, top: originY }}
            initial={{ x: 0, y: 0 }}
            animate={{ x: offset.x, y: offset.y }}
            transition={transition}
          />
        );
      })}
    </>
  );
}

interface PieceMotion {
  readonly initial: {
    readonly x: number;
    readonly y: number;
    readonly rotate: number;
  };
  readonly animate: {
    readonly x: number | number[];
    readonly y: number | number[];
    readonly rotate: number;
  };
  readonly transition: {
    readonly duration: number;
    readonly ease: 'easeInOut' | 'easeOut';
    readonly repeat?: number;
    readonly times?: number[];
  };
}

function pieceMotion(input: {
  readonly pieceId: string;
  readonly reducedMotion: boolean;
  readonly lunge: Lunge | null;
  readonly phase: MutinyPhase | undefined;
  readonly presets: ThemeManifest['animation_presets'];
}): PieceMotion {
  const turned = isTurnedAway(input.phase);
  const rotate = turned ? input.presets.back_turn.rotateDeg : 0;
  const activeLunge =
    !input.reducedMotion &&
    input.lunge !== null &&
    input.lunge.pieceId === input.pieceId
      ? input.lunge
      : null;
  if (activeLunge !== null) {
    const offset = lungeOffset(
      activeLunge.from,
      activeLunge.to,
      input.presets.lunge.travelPx,
    );
    return lungeMotion(
      offset.x,
      offset.y,
      input.presets.lunge.periodMs,
      input.presets.hitstop.periodMs,
      rotate,
    );
  }
  if (input.reducedMotion) return stillMotion(rotate);
  const shivering = isShivering(input.phase);
  const preset = shivering
    ? input.presets.mutiny_shiver
    : input.presets.idle_sway;
  return swayMotion(
    shivering ? 'x' : 'y',
    preset.amplitudePx,
    preset.periodMs,
    rotate,
  );
}

function stillMotion(rotate: number): PieceMotion {
  return {
    initial: { x: 0, y: 0, rotate },
    animate: { x: 0, y: 0, rotate },
    transition: { duration: 0, ease: 'easeOut' },
  };
}

function swayMotion(
  axis: 'x' | 'y',
  amplitudePx: number,
  periodMs: number,
  rotate: number,
): PieceMotion {
  const loop =
    axis === 'x'
      ? [0, -amplitudePx, amplitudePx, -amplitudePx, 0]
      : [0, -amplitudePx, 0, amplitudePx, 0];
  return {
    initial: { x: 0, y: 0, rotate },
    animate: {
      x: axis === 'x' ? loop : 0,
      y: axis === 'y' ? loop : 0,
      rotate,
    },
    transition: {
      duration: periodMs / 1000,
      ease: 'easeInOut',
      repeat: Infinity,
    },
  };
}

function lungeMotion(
  fromX: number,
  fromY: number,
  travelMs: number,
  holdMs: number,
  rotate: number,
): PieceMotion {
  const total = Math.max(1, travelMs + holdMs);
  return {
    initial: { x: fromX, y: fromY, rotate },
    animate: { x: [fromX, 0, 0], y: [fromY, 0, 0], rotate },
    transition: {
      duration: total / 1000,
      ease: 'easeOut',
      times: [0, travelMs / total, 1],
    },
  };
}

interface PlacedBubble {
  readonly key: string;
  readonly pieceId: string;
  readonly text: string;
  readonly leftPx: number;
  readonly topPx: number;
}

function placedSpeech(
  state: StudioBoardState,
  manifest: ThemeManifest,
  boardPx: number,
): readonly PlacedBubble[] {
  const visible = visibleSpeech(state.speech, manifest.speech.maxVisible);
  const resolved: {
    readonly key: string;
    readonly pieceId: string;
    readonly square: string;
    readonly text: string;
    readonly anchorX: number;
    readonly anchorY: number;
  }[] = [];
  for (const item of visible) {
    const speaker = state.pieces.find((piece) => piece.id === item.pieceId);
    if (speaker === undefined) continue;
    const theme = roleTheme(manifest, speaker.role);
    const quip = quipById(theme, item.quipId);
    if (quip === null) continue;
    const anchor = theme.anchor;
    resolved.push({
      key: item.key,
      pieceId: item.pieceId,
      square: item.square,
      text: quip.text,
      anchorX: anchor.x,
      anchorY: anchor.y,
    });
  }
  const stacked = new Map<string, number>();
  const preferred = resolved.map((bubble) => {
    const stackIndex = stacked.get(bubble.square) ?? 0;
    stacked.set(bubble.square, stackIndex + 1);
    return placeBubble({
      square: bubble.square,
      anchorX: bubble.anchorX,
      anchorY: bubble.anchorY,
      boardPx,
      bubbleWidthPx: BUBBLE_WIDTH_PX,
      bubbleHeightPx: BUBBLE_HEIGHT_PX,
      stackIndex,
    });
  });
  const separated = separateBubbles(
    preferred,
    BUBBLE_WIDTH_PX,
    BUBBLE_HEIGHT_PX,
    boardPx,
    pieceObstacles(state.pieces, boardPx),
  );
  return resolved.map((bubble, index) => {
    const placed = separated[index];
    return {
      key: bubble.key,
      pieceId: bubble.pieceId,
      text: bubble.text,
      leftPx: placed?.leftPx ?? 0,
      topPx: placed?.topPx ?? 0,
    };
  });
}

function pieceObstacles(
  pieces: readonly PresentationPiece[],
  boardPx: number,
): { leftPx: number; topPx: number; widthPx: number; heightPx: number }[] {
  const obstacles: {
    leftPx: number;
    topPx: number;
    widthPx: number;
    heightPx: number;
  }[] = [];
  for (const piece of pieces) {
    const origin = squareOrigin(piece.square, boardPx);
    if (origin === null) continue;
    obstacles.push({
      leftPx:
        origin.leftPx +
        ghostShift(piece.onBoard, origin.leftPx, origin.sizePx, boardPx),
      topPx: origin.topPx,
      widthPx: origin.sizePx,
      heightPx: origin.sizePx,
    });
  }
  return obstacles;
}

function useSpeechDelays(
  bubbles: readonly PlacedBubble[],
  gapMs: number,
): ReadonlyMap<string, number> {
  const seen = useRef(new Set<string>());
  const delays = useRef(new Map<string, number>());
  if (bubbles.length === 0) {
    seen.current.clear();
    delays.current.clear();
  }
  let fresh = 0;
  for (const bubble of bubbles) {
    if (seen.current.has(bubble.key)) continue;
    delays.current.set(bubble.key, speechStartDelay(fresh, gapMs));
    seen.current.add(bubble.key);
    fresh += 1;
  }
  return delays.current;
}

function bubbleStyle(
  leftPx: number,
  topPx: number,
  holdMs: number,
  delayMs: number,
  docked: boolean,
): CSSProperties {
  if (docked) {
    return {
      '--speech-hold': `${holdMs}ms`,
      '--speech-delay': `${delayMs}ms`,
    } as CSSProperties;
  }
  return {
    left: `${leftPx}px`,
    top: `${topPx}px`,
    width: BUBBLE_WIDTH_PX,
    height: BUBBLE_HEIGHT_PX,
    '--speech-hold': `${holdMs}ms`,
    '--speech-delay': `${delayMs}ms`,
  } as CSSProperties;
}

function drawOrder(
  pieces: readonly PresentationPiece[],
): readonly PresentationPiece[] {
  return [...pieces].sort((left, right) => {
    if (left.onBoard === right.onBoard) return 0;
    return left.onBoard ? 1 : -1;
  });
}
