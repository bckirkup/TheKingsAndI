import type { ReactNode } from 'react';

import { IconButton } from './ArenaWindow';
import {
  CAMERA_LIMITS,
  CAMERA_PRESETS,
  DEFAULT_CAMERA,
  nudgeCamera,
  type ArenaCamera,
  type CameraAxis,
} from './camera';
import {
  addChatWindow,
  applyLayoutPreset,
  CHAT_CHANNEL_LABEL,
  CHAT_CHANNELS,
  DOCKS,
  MARKER_MODES,
  MAX_CHAT_WINDOWS,
  OPACITY_MIN,
  PROMPT_PLACEMENTS,
  removeChatWindow,
  SIZES,
  STATUS_SECTIONS,
  toggleMember,
  updateChatWindow,
  updateFrame,
  type ArenaSettings,
  type PanelFrame,
} from './settings';

export function CameraPad({
  camera,
  onCamera,
}: {
  readonly camera: ArenaCamera;
  readonly onCamera: (camera: ArenaCamera) => void;
}): JSX.Element {
  const step = (
    label: string,
    glyph: string,
    axis: CameraAxis,
    dir: number,
  ) => {
    const limit = CAMERA_LIMITS[axis];
    const atLimit =
      dir < 0 ? camera[axis] <= limit.min : camera[axis] >= limit.max;
    return (
      <button
        type="button"
        className="arena-icon"
        aria-label={label}
        title={label}
        disabled={atLimit}
        onClick={() => {
          onCamera(nudgeCamera(camera, { [axis]: dir * limit.step }));
        }}
      >
        <span aria-hidden="true">{glyph}</span>
      </button>
    );
  };
  return (
    <div
      className="arena-camera"
      role="group"
      aria-label="Camera"
      title="Drag the scene to orbit, Shift-drag to pan, scroll to zoom. Keys: Q/E, W/S, +/-, R."
    >
      <div className="arena-camera__row">
        {step('Rotate left', '⟲', 'yaw', 1)}
        {step('Rotate right', '⟳', 'yaw', -1)}
        {step('Tilt up', '▲', 'pitch', 1)}
        {step('Tilt down', '▼', 'pitch', -1)}
        {step('Zoom out', '−', 'zoom', -1)}
        {step('Zoom in', '+', 'zoom', 1)}
        <IconButton
          label="Reset camera"
          glyph="⌂"
          onClick={() => {
            onCamera(DEFAULT_CAMERA);
          }}
        />
      </div>
      <div className="arena-chips">
        {CAMERA_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="arena-chip"
            aria-pressed={
              preset.camera.yaw === camera.yaw &&
              preset.camera.pitch === camera.pitch &&
              preset.camera.zoom === camera.zoom
            }
            onClick={() => {
              onCamera(preset.camera);
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string;
  readonly value: T;
  readonly options: readonly T[];
  readonly onChange: (value: T) => void;
}) {
  return (
    <div className="arena-field" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="arena-chips">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            className="arena-chip"
            aria-pressed={option === value}
            onClick={() => {
              onChange(option);
            }}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

function Toggle({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  readonly value: boolean;
  readonly onChange: (value: boolean) => void;
}) {
  return (
    <label className="arena-field arena-field--check">
      <input
        type="checkbox"
        checked={value}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      {label}
    </label>
  );
}

function FrameFields({
  frame,
  onFrame,
}: {
  readonly frame: PanelFrame;
  readonly onFrame: (patch: Partial<PanelFrame>) => void;
}) {
  return (
    <>
      <Toggle
        label="Visible"
        value={frame.visible}
        onChange={(visible) => {
          onFrame({ visible });
        }}
      />
      <Choice
        label="Dock"
        value={frame.dock}
        options={DOCKS}
        onChange={(dock) => {
          onFrame({ dock });
        }}
      />
      <Choice
        label="Size"
        value={frame.size}
        options={SIZES}
        onChange={(size) => {
          onFrame({ size });
        }}
      />
    </>
  );
}

function Group({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <fieldset className="arena-group">
      <legend>{title}</legend>
      {children}
    </fieldset>
  );
}

export function LayoutDrawer({
  settings: s,
  onChange,
  onClose,
}: {
  readonly settings: ArenaSettings;
  readonly onChange: (next: ArenaSettings) => void;
  readonly onClose: () => void;
}): JSX.Element {
  const prompts = (patch: Partial<ArenaSettings['prompts']>) => {
    onChange({ ...s, prompts: { ...s.prompts, ...patch } });
  };
  const chat = (patch: Partial<ArenaSettings['chat']>) => {
    onChange({ ...s, chat: { ...s.chat, ...patch } });
  };
  return (
    <aside className="arena-drawer" aria-label="Layout settings">
      <header className="arena-window__bar">
        <h2>Layout</h2>
        <IconButton label="Close layout settings" glyph="×" onClick={onClose} />
      </header>
      <div className="arena-drawer__body">
        <Group title="Presets">
          <div className="arena-chips">
            {(['standard', 'split', 'clear'] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                className="arena-chip"
                onClick={() => {
                  onChange(applyLayoutPreset(s, preset));
                }}
              >
                {preset}
              </button>
            ))}
          </div>
          <label className="arena-field">
            <span>Window opacity</span>
            <input
              type="range"
              min={OPACITY_MIN}
              max={1}
              step={0.05}
              value={s.opacity}
              onChange={(event) => {
                onChange({ ...s, opacity: Number(event.target.value) });
              }}
            />
          </label>
        </Group>

        <Group title="Chat">
          <Choice
            label="Text size"
            value={s.chat.textSize}
            options={SIZES}
            onChange={(textSize) => {
              chat({ textSize });
            }}
          />
          <Toggle
            label="Show move numbers"
            value={s.chat.stamps}
            onChange={(stamps) => {
              chat({ stamps });
            }}
          />
          <Toggle
            label="Show message box"
            value={s.chat.composer}
            onChange={(composer) => {
              chat({ composer });
            }}
          />
          <button
            type="button"
            className="arena-btn"
            disabled={s.chats.length >= MAX_CHAT_WINDOWS}
            onClick={() => {
              onChange(addChatWindow(s));
            }}
          >
            Add chat window
          </button>
        </Group>

        {s.chats.map((c) => (
          <Group key={c.id} title={`Window: ${c.title}`}>
            <label className="arena-field">
              <span>Title</span>
              <input
                value={c.title}
                maxLength={24}
                onChange={(event) => {
                  onChange(
                    updateChatWindow(s, c.id, { title: event.target.value }),
                  );
                }}
              />
            </label>
            <div className="arena-chips">
              {CHAT_CHANNELS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  className="arena-chip"
                  aria-pressed={c.channels.includes(ch)}
                  onClick={() => {
                    onChange(
                      updateChatWindow(s, c.id, {
                        channels: toggleMember(c.channels, ch, CHAT_CHANNELS),
                      }),
                    );
                  }}
                >
                  {CHAT_CHANNEL_LABEL[ch]}
                </button>
              ))}
            </div>
            <FrameFields
              frame={c}
              onFrame={(f) => {
                onChange(updateFrame(s, c.id, f));
              }}
            />
            {s.chats.length > 1 ? (
              <button
                type="button"
                className="arena-btn"
                onClick={() => {
                  onChange(removeChatWindow(s, c.id));
                }}
              >
                Remove window
              </button>
            ) : null}
          </Group>
        ))}

        <Group title="Prompts">
          <Choice
            label="Placement"
            value={s.prompts.placement}
            options={PROMPT_PLACEMENTS}
            onChange={(placement) => {
              prompts({ placement });
            }}
          />
          <Choice
            label="Detail"
            value={s.prompts.detail}
            options={['full', 'brief']}
            onChange={(detail) => {
              prompts({ detail });
            }}
          />
          <Toggle
            label="Show notices"
            value={s.prompts.notices}
            onChange={(notices) => {
              prompts({ notices });
            }}
          />
          <Toggle
            label="Confirm each order"
            value={s.prompts.confirmOrders}
            onChange={(confirmOrders) => {
              prompts({ confirmOrders });
            }}
          />
          <Toggle
            label="Number-key shortcuts"
            value={s.prompts.hotkeys}
            onChange={(hotkeys) => {
              prompts({ hotkeys });
            }}
          />
        </Group>

        <Group title="Status">
          <FrameFields
            frame={s.status}
            onFrame={(f) => {
              onChange(updateFrame(s, 'status', f));
            }}
          />
          {STATUS_SECTIONS.map((section) => (
            <Toggle
              key={section}
              label={`Show ${section === 'fallen' ? 'fallen pieces' : section}`}
              value={s.status.sections.includes(section)}
              onChange={() => {
                onChange({
                  ...s,
                  status: {
                    ...s.status,
                    sections: toggleMember(
                      s.status.sections,
                      section,
                      STATUS_SECTIONS,
                    ),
                  },
                });
              }}
            />
          ))}
          <Choice
            label="Overhead bars"
            value={s.markers}
            options={MARKER_MODES}
            onChange={(markers) => {
              onChange({ ...s, markers });
            }}
          />
        </Group>

        <Group title="Scene">
          <p className="arena-muted">
            Drag the scene to orbit, Shift-drag to pan, and scroll to zoom.
            Keys: Q/E rotate, W/S tilt, +/- zoom, R reset, H hide interface.
          </p>
          <Toggle
            label="Speech bubbles"
            value={s.bubbles}
            onChange={(bubbles) => {
              onChange({ ...s, bubbles });
            }}
          />
          <Toggle
            label="Board coordinates"
            value={s.coordinates}
            onChange={(coordinates) => {
              onChange({ ...s, coordinates });
            }}
          />
          <Toggle
            label="Atmosphere effects"
            value={s.atmosphere}
            onChange={(atmosphere) => {
              onChange({ ...s, atmosphere });
            }}
          />
          <Toggle
            label="Camera leans toward the action"
            value={s.followAction}
            onChange={(followAction) => {
              onChange({ ...s, followAction });
            }}
          />
        </Group>
      </div>
    </aside>
  );
}
