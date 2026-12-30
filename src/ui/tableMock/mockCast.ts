export type TableChannel = 'table' | 'whisper' | 'facilitator' | 'piece';

export type PresenceStatus = 'ready' | 'thinking' | 'away' | 'speaking';

export interface TableSeat {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly status: PresenceStatus;
  readonly marker: string;
}

export interface TableChatLine {
  readonly id: string;
  readonly channel: TableChannel;
  readonly speaker: string;
  readonly text: string;
  readonly at: string;
}

export const TABLE_SEATS: readonly TableSeat[] = [
  {
    id: 'you',
    name: 'You',
    role: 'White commander',
    status: 'ready',
    marker: 'Your move',
  },
  {
    id: 'opp',
    name: 'Mara Voss',
    role: 'Black commander',
    status: 'thinking',
    marker: 'Considering',
  },
  {
    id: 'fac',
    name: 'Ilya Ren',
    role: 'Facilitator',
    status: 'ready',
    marker: 'Watching',
  },
  {
    id: 'spec',
    name: 'Cohort gallery',
    role: '3 watching',
    status: 'away',
    marker: 'Muted',
  },
];

export const OPENING_CHAT: readonly TableChatLine[] = [
  {
    id: 'c1',
    channel: 'facilitator',
    speaker: 'Ilya Ren',
    text: 'Table is open. Speak to the room, a rival, or me. Piece talk stays on the left.',
    at: '09:00',
  },
  {
    id: 'c2',
    channel: 'table',
    speaker: 'Mara Voss',
    text: 'I will take the black side. Clocks at 15.',
    at: '09:01',
  },
  {
    id: 'c3',
    channel: 'whisper',
    speaker: 'You',
    text: 'If the kingside stays quiet, I will keep the conversation on the queenside.',
    at: '09:01',
  },
];

export function pieceConversation(
  role: string,
  square: string,
  mood: string,
): readonly string[] {
  return [
    `${role} on ${square} is ${mood}.`,
    moodLine(role, mood),
    'The order still waits on you. A refusal would come back here, in words.',
  ];
}

function moodLine(role: string, mood: string): string {
  switch (mood) {
    case 'smug':
      return `${role} likes the last order and wants that remembered.`;
    case 'panicked':
      return `${role} sees danger and wants the reason named.`;
    case 'defiant':
      return `${role} will hear the order and may still refuse it.`;
    case 'mutinous':
      return `${role} is close to walking. The room can see it.`;
    default:
      return `${role} is waiting, face readable, no drama yet.`;
  }
}

export function moodForSquare(square: string, role: string): string {
  if (square === 'e2' && role === 'Pawn') return 'defiant';
  if (square === 'g1' && role === 'Knight') return 'smug';
  if (square === 'c8' && role === 'Bishop') return 'panicked';
  if (square === 'b8' && role === 'Knight') return 'mutinous';
  return 'idle';
}

export function statusForSquare(square: string): string {
  if (square === 'e1' || square === 'e8') return 'Crown';
  if (square === 'e2') return 'Wary';
  if (square === 'b8') return 'Hostile';
  if (square === 'g1') return 'Loyal';
  return 'Steady';
}
