/**
 * Player-adjustable arena layout. View preferences only: nothing here is
 * read by the match.
 */
import { clamp, clampCamera, DEFAULT_CAMERA, type ArenaCamera } from './camera';

export const CHAT_CHANNELS = ['ranks', 'battle', 'counsel', 'notes'] as const;
export type ChatChannel = (typeof CHAT_CHANNELS)[number];

export const CHAT_CHANNEL_LABEL: Readonly<Record<ChatChannel, string>> = {
  ranks: 'Ranks',
  battle: 'Battle',
  counsel: 'Counsel',
  notes: 'Notes',
};

export const DOCKS = ['left', 'right', 'float'] as const;
export type Dock = (typeof DOCKS)[number];

export const SIZES = ['compact', 'regular', 'large'] as const;
export type PanelSize = (typeof SIZES)[number];

export const SIZE_WIDTH: Readonly<Record<PanelSize, number>> = {
  compact: 250,
  regular: 300,
  large: 370,
};

export interface PanelFrame {
  readonly visible: boolean;
  readonly collapsed: boolean;
  readonly dock: Dock;
  readonly size: PanelSize;
  /** Floating position as a fraction of the viewport. */
  readonly x: number;
  readonly y: number;
}

export interface ChatWindowConfig extends PanelFrame {
  readonly id: string;
  readonly title: string;
  readonly channels: readonly ChatChannel[];
}

export const STATUS_SECTIONS = ['army', 'unit', 'roster', 'fallen'] as const;
export type StatusSection = (typeof STATUS_SECTIONS)[number];

export const PROMPT_PLACEMENTS = ['bottom', 'center', 'top'] as const;
export type PromptPlacement = (typeof PROMPT_PLACEMENTS)[number];

export const MARKER_MODES = ['all', 'alerts', 'off'] as const;
export type MarkerMode = (typeof MARKER_MODES)[number];

export interface ArenaSettings {
  readonly chats: readonly ChatWindowConfig[];
  readonly status: PanelFrame & {
    readonly sections: readonly StatusSection[];
  };
  readonly prompts: {
    readonly placement: PromptPlacement;
    readonly detail: 'full' | 'brief';
    readonly notices: boolean;
    readonly confirmOrders: boolean;
    readonly hotkeys: boolean;
  };
  readonly chat: {
    readonly textSize: PanelSize;
    readonly stamps: boolean;
    readonly composer: boolean;
  };
  readonly opacity: number;
  readonly markers: MarkerMode;
  readonly bubbles: boolean;
  readonly coordinates: boolean;
  readonly atmosphere: boolean;
  readonly followAction: boolean;
  readonly camera: ArenaCamera;
}

export const MAX_CHAT_WINDOWS = 3;
export const OPACITY_MIN = 0.35;

const frame = (dock: Dock, x: number, y: number): PanelFrame => ({
  visible: true,
  collapsed: false,
  dock,
  size: 'regular',
  x,
  y,
});

export const DEFAULT_SETTINGS: ArenaSettings = {
  chats: [
    {
      ...frame('right', 0.7, 0.5),
      id: 'chat-1',
      title: 'Comms',
      channels: [...CHAT_CHANNELS],
    },
  ],
  status: { ...frame('left', 0.02, 0.12), sections: [...STATUS_SECTIONS] },
  prompts: {
    placement: 'bottom',
    detail: 'full',
    notices: true,
    confirmOrders: false,
    hotkeys: true,
  },
  chat: { textSize: 'regular', stamps: true, composer: true },
  opacity: 0.78,
  markers: 'all',
  bubbles: true,
  coordinates: true,
  atmosphere: true,
  followAction: true,
  camera: DEFAULT_CAMERA,
};

export type LayoutPreset = 'standard' | 'split' | 'clear';

export function applyLayoutPreset(
  current: ArenaSettings,
  preset: LayoutPreset,
): ArenaSettings {
  const base = { ...DEFAULT_SETTINGS, camera: current.camera };
  switch (preset) {
    case 'standard':
      return base;
    case 'split':
      return {
        ...base,
        status: { ...base.status, sections: ['army', 'unit', 'fallen'] },
        chats: [
          {
            ...frame('right', 0.7, 0.12),
            id: 'chat-1',
            title: 'Voices',
            channels: ['ranks', 'counsel', 'notes'],
          },
          {
            ...frame('right', 0.7, 0.55),
            id: 'chat-2',
            title: 'Battle log',
            channels: ['battle'],
          },
        ],
      };
    case 'clear':
      return {
        ...base,
        status: { ...base.status, collapsed: true },
        chats: base.chats.map((chat) => ({ ...chat, collapsed: true })),
        prompts: { ...base.prompts, detail: 'brief' },
        markers: 'alerts',
      };
    default: {
      const never: never = preset;
      return never;
    }
  }
}

export function toggleMember<T>(
  list: readonly T[],
  member: T,
  order: readonly T[],
): T[] {
  return order.filter((item) =>
    item === member ? !list.includes(item) : list.includes(item),
  );
}

export function addChatWindow(settings: ArenaSettings): ArenaSettings {
  if (settings.chats.length >= MAX_CHAT_WINDOWS) return settings;
  const used = new Set(settings.chats.map((chat) => chat.id));
  const n = [1, 2, 3].find((i) => !used.has(`chat-${String(i)}`)) ?? 1;
  const options: readonly (readonly [string, ChatChannel])[] = [
    ['Battle log', 'battle'],
    ['Voices', 'ranks'],
    ['Counsel', 'counsel'],
  ];
  const taken = new Set(settings.chats.map((chat) => chat.title));
  const [title, channel] = options.find(([t]) => !taken.has(t)) ?? [
    'Comms',
    'ranks',
  ];
  const added: ChatWindowConfig = {
    ...frame('left', 0.4, 0.5),
    id: `chat-${String(n)}`,
    title,
    channels: [channel],
  };
  return { ...settings, chats: [...settings.chats, added] };
}

export function removeChatWindow(
  settings: ArenaSettings,
  id: string,
): ArenaSettings {
  if (settings.chats.length <= 1) return settings;
  return { ...settings, chats: settings.chats.filter((c) => c.id !== id) };
}

export function updateChatWindow(
  settings: ArenaSettings,
  id: string,
  patch: Partial<Omit<ChatWindowConfig, 'id'>>,
): ArenaSettings {
  return {
    ...settings,
    chats: settings.chats.map((c) => (c.id === id ? { ...c, ...patch } : c)),
  };
}

export function updateFrame(
  settings: ArenaSettings,
  id: string,
  patch: Partial<PanelFrame>,
): ArenaSettings {
  if (id === 'status') {
    return { ...settings, status: { ...settings.status, ...patch } };
  }
  return updateChatWindow(settings, id, patch);
}

/** Width taken by the windows docked on one side. */
export function dockWidth(settings: ArenaSettings, dock: Dock): number {
  const frames: PanelFrame[] = [settings.status, ...settings.chats];
  return frames
    .filter((f) => f.visible && !f.collapsed && f.dock === dock)
    .reduce((widest, f) => Math.max(widest, SIZE_WIDTH[f.size]), 0);
}

/** Pixels kept under a floating window so its header and composer stay usable. */
export const FLOAT_ROOM = 220;

/** Dropping a dragged window near a screen edge docks it there. */
export function dropFrame(
  left: number,
  top: number,
  width: number,
  view: { readonly width: number; readonly height: number },
): Partial<PanelFrame> {
  const edge = 28;
  const x = clamp(left, 0, Math.max(0, view.width - width)) / view.width;
  const y = clamp(top, 0, Math.max(0, view.height - FLOAT_ROOM)) / view.height;
  if (left < edge) return { dock: 'left' };
  if (left + width > view.width - edge) return { dock: 'right' };
  return { dock: 'float', x, y };
}

type Loose = Record<string, unknown>;

function obj(input: unknown): Loose {
  return typeof input === 'object' && input !== null && !Array.isArray(input)
    ? (input as Loose)
    : {};
}

function bool(input: unknown, fallback: boolean): boolean {
  return typeof input === 'boolean' ? input : fallback;
}

function num(input: unknown, fallback: number, min: number, max: number) {
  return typeof input === 'number' && Number.isFinite(input)
    ? clamp(input, min, max)
    : fallback;
}

function oneOf<T extends string>(
  input: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.find((item) => item === input) ?? fallback;
}

function members<T extends string>(
  input: unknown,
  allowed: readonly T[],
  fallback: readonly T[],
): readonly T[] {
  return Array.isArray(input)
    ? allowed.filter((item) => input.includes(item))
    : fallback;
}

function readFrame(input: Loose, fallback: PanelFrame): PanelFrame {
  return {
    visible: bool(input['visible'], fallback.visible),
    collapsed: bool(input['collapsed'], fallback.collapsed),
    dock: oneOf(input['dock'], DOCKS, fallback.dock),
    size: oneOf(input['size'], SIZES, fallback.size),
    x: num(input['x'], fallback.x, 0, 0.95),
    y: num(input['y'], fallback.y, 0, 0.92),
  };
}

function readChats(input: unknown): readonly ChatWindowConfig[] {
  const fallback = DEFAULT_SETTINGS.chats[0];
  if (!Array.isArray(input) || fallback === undefined) {
    return DEFAULT_SETTINGS.chats;
  }
  const chats = input.slice(0, MAX_CHAT_WINDOWS).map((entry, i) => {
    const raw = obj(entry);
    const title = typeof raw['title'] === 'string' ? raw['title'] : '';
    return {
      ...readFrame(raw, fallback),
      id: `chat-${String(i + 1)}`,
      title: title.trim().slice(0, 24) || 'Comms',
      channels: members(raw['channels'], CHAT_CHANNELS, fallback.channels),
    };
  });
  return chats.length > 0 ? chats : DEFAULT_SETTINGS.chats;
}

/** Accept stored preferences field by field; anything invalid falls back. */
export function parseSettings(text: string | null): ArenaSettings {
  if (text === null) return DEFAULT_SETTINGS;
  let raw: Loose;
  try {
    raw = obj(JSON.parse(text));
  } catch {
    return DEFAULT_SETTINGS;
  }
  const d = DEFAULT_SETTINGS;
  const status = obj(raw['status']);
  const prompts = obj(raw['prompts']);
  const chat = obj(raw['chat']);
  const cam = obj(raw['camera']);
  const axis = (key: keyof ArenaCamera): number =>
    num(cam[key], d.camera[key], -1000, 1000);
  return {
    chats: readChats(raw['chats']),
    status: {
      ...readFrame(status, d.status),
      sections: members(status['sections'], STATUS_SECTIONS, d.status.sections),
    },
    prompts: {
      placement: oneOf(
        prompts['placement'],
        PROMPT_PLACEMENTS,
        d.prompts.placement,
      ),
      detail: oneOf(prompts['detail'], ['full', 'brief'], d.prompts.detail),
      notices: bool(prompts['notices'], d.prompts.notices),
      confirmOrders: bool(prompts['confirmOrders'], d.prompts.confirmOrders),
      hotkeys: bool(prompts['hotkeys'], d.prompts.hotkeys),
    },
    chat: {
      textSize: oneOf(chat['textSize'], SIZES, d.chat.textSize),
      stamps: bool(chat['stamps'], d.chat.stamps),
      composer: bool(chat['composer'], d.chat.composer),
    },
    opacity: num(raw['opacity'], d.opacity, OPACITY_MIN, 1),
    markers: oneOf(raw['markers'], MARKER_MODES, d.markers),
    bubbles: bool(raw['bubbles'], d.bubbles),
    coordinates: bool(raw['coordinates'], d.coordinates),
    atmosphere: bool(raw['atmosphere'], d.atmosphere),
    followAction: bool(raw['followAction'], d.followAction),
    camera: clampCamera({
      yaw: axis('yaw'),
      pitch: axis('pitch'),
      zoom: axis('zoom'),
      panX: axis('panX'),
      panY: axis('panY'),
    }),
  };
}

const STORAGE_KEY = 'kings.arena.settings.v1';

export function loadSettings(): ArenaSettings {
  try {
    return parseSettings(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ArenaSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable in private browsing; the layout still works.
  }
}
