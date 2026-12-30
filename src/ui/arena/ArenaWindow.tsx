import { useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { dropFrame, FLOAT_ROOM, SIZE_WIDTH, type PanelFrame } from './settings';

export interface ArenaWindowProps {
  readonly title: string;
  readonly frame: PanelFrame;
  readonly onFrame: (patch: Partial<PanelFrame>) => void;
  readonly tools?: ReactNode;
  readonly children: ReactNode;
  readonly grow?: boolean;
}

export function IconButton({
  label,
  glyph,
  onClick,
  pressed,
}: {
  readonly label: string;
  readonly glyph: string;
  readonly onClick: () => void;
  readonly pressed?: boolean;
}): JSX.Element {
  return (
    <button
      type="button"
      className="arena-icon"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <span aria-hidden="true">{glyph}</span>
    </button>
  );
}

export function ArenaWindow({
  title,
  frame,
  onFrame,
  tools,
  children,
  grow = false,
}: ArenaWindowProps): JSX.Element {
  const ref = useRef<HTMLElement | null>(null);
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const width = SIZE_WIDTH[frame.size];

  let style: CSSProperties = { width };
  if (drag !== null) {
    style = { width, position: 'fixed', left: drag.x, top: drag.y, zIndex: 50 };
  } else if (frame.dock === 'float') {
    style = {
      width,
      position: 'absolute',
      left: `min(${String(frame.x * 100)}%, calc(100% - ${String(width)}px))`,
      top: `min(${String(frame.y * 100)}%, calc(100% - ${String(FLOAT_ROOM)}px))`,
      maxHeight: `calc(100% - min(${String(frame.y * 100)}%, calc(100% - ${String(FLOAT_ROOM)}px)) - 12px)`,
    };
  }

  const end = (): void => {
    grab.current = null;
    if (drag === null) return;
    setDrag(null);
    onFrame(
      dropFrame(drag.x, drag.y, width, {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
    );
  };

  return (
    <section
      ref={ref}
      className="arena-window"
      aria-label={title}
      data-dock={frame.dock}
      data-collapsed={frame.collapsed}
      data-grow={grow}
      data-dragging={drag !== null}
      style={style}
    >
      <header
        className="arena-window__bar"
        title="Drag to move. Drop near a screen edge to dock."
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest('button') !== null) return;
          const rect = ref.current?.getBoundingClientRect();
          if (rect === undefined) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          grab.current = {
            dx: event.clientX - rect.left,
            dy: event.clientY - rect.top,
          };
        }}
        onPointerMove={(event) => {
          const g = grab.current;
          if (g === null) return;
          setDrag({ x: event.clientX - g.dx, y: event.clientY - g.dy });
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <h2>{title}</h2>
        {tools}
        <IconButton
          label={`${frame.collapsed ? 'Expand' : 'Collapse'} ${title}`}
          glyph={frame.collapsed ? '▸' : '▾'}
          onClick={() => {
            onFrame({ collapsed: !frame.collapsed });
          }}
        />
        <IconButton
          label={`Hide ${title}`}
          glyph="×"
          onClick={() => {
            onFrame({ visible: false });
          }}
        />
      </header>
      {frame.collapsed ? null : children}
    </section>
  );
}
