/**
 * Translate a live match into the arena's view model. Only band words and
 * board facts leave this module.
 */
import { Chess } from 'chess.js';

import type { LivingBoard, MoveIntent } from '../chess';
import type {
  DialogueCue,
  MatchSessionSnapshot,
  PendingVerdict,
} from '../orchestration/matchSession';
import type { PresentationPiece } from '../ui/themeSlice/contract';
import type { ObservationPiece } from '../orchestration/observation';
import { ENGINE_CONFIG } from '../psychology/config';
import { calculateEngineSearchDepth } from '../psychology/depth';
import type { ArenaPrompt, OrderOption, Tone } from '../ui/arena/model';
import {
  judgementGapWord,
  objectionStrengthWord,
  sightBandWord,
  trustChangeWord,
} from '../ui/qualitativeLabels';

export interface ArenaOrder extends OrderOption {
  readonly intent: MoveIntent;
}

/** Every legal move, including each promotion, in the board's own order. */
export function arenaOrders(board: LivingBoard): ArenaOrder[] {
  const san = new Map<string, string>();
  for (const move of new Chess(board.fen()).moves({ verbose: true })) {
    san.set(`${move.from}${move.to}${move.promotion ?? ''}`, move.san);
  }
  return board.legalMoves().map((intent) => {
    const key = `${intent.from}${intent.to}`;
    return {
      from: intent.from,
      to: intent.to,
      san: san.get(key + (intent.promotion ?? '').toLowerCase()) ?? key,
      intent,
    };
  });
}

/**
 * The order a square click or a coordinate gives. A promotion square offers
 * several moves; the queen is the default, and typed SAN names any other.
 */
export function orderAt(
  orders: readonly ArenaOrder[],
  from: string,
  to: string,
): ArenaOrder | undefined {
  const matches = orders.filter((o) => o.from === from && o.to === to);
  return matches.find((o) => o.intent.promotion === 'Q') ?? matches[0];
}

export function checkedKing(board: LivingBoard): string | null {
  if (!board.isCheck()) return null;
  return (
    board.piecesOf(board.turn()).find((p) => p.role === 'K')?.square ?? null
  );
}

export interface ArenaActions {
  readonly override: () => void;
  readonly replan: () => void;
  readonly acknowledge: () => void;
  readonly step: () => void;
  readonly fastForward: () => void;
  readonly exit?: () => void;
}

type Snapshot = Pick<
  MatchSessionSnapshot,
  'phase' | 'pending' | 'dialogueCue' | 'ply' | 'winScore' | 'dismissed'
>;

const BASE = { quote: null, pieceId: null, facts: [], optional: false };

function outcomeTitle(s: Snapshot): string {
  if (s.phase === 'rout') return 'Your army has broken';
  if (s.dismissed) return 'The King has finished the match';
  if (s.winScore > 50) return 'Victory';
  if (s.winScore < 50) return 'Defeat';
  return 'A draw';
}

export function arenaDecision(
  s: Snapshot,
  nameOf: (id: string, role: string) => string,
  line: string | null,
  act: ArenaActions,
): ArenaPrompt | null {
  const pending = s.pending;
  if (pending !== null) {
    const who = nameOf(pending.actor.id, pending.actor.role);
    const common = {
      ...BASE,
      id: `${pending.verdict}-${String(s.ply)}-${pending.san}`,
      pieceId: pending.actor.id,
      quote: line,
    };
    if (pending.verdict === 'DESERTION_MUTINY') {
      return {
        ...common,
        tone: 'bad',
        kicker: 'Desertion',
        title: `${who} is leaving`,
        body: `${who} walks off the board rather than play ${pending.san}. The others will weigh what this means for them.`,
        actions: [
          {
            id: 'ack',
            label: 'Let them go',
            kind: 'danger',
            run: act.acknowledge,
          },
        ],
      };
    }
    const depth = calculateEngineSearchDepth(
      pending.actor.E_i,
      pending.actor.engagementFactor,
    );
    return {
      ...common,
      tone: 'warn',
      kicker: 'Order refused',
      title: `${who} refuses ${pending.san}`,
      body: 'You can choose another order freely, or insist and pay for it in trust.',
      facts: [
        {
          label: 'Objection',
          value: objectionStrengthWord(
            pending.outcome.refusalThreshold - pending.outcome.perceivedValue,
          ),
        },
        {
          label: 'Their view',
          value: judgementGapWord(
            pending.moveEval.vLeaderImplied - pending.moveEval.deltaV_board,
          ),
        },
        { label: 'Sight', value: sightBandWord(depth) },
        {
          label: 'If forced',
          value: `Trust cost is ${trustChangeWord(ENGINE_CONFIG.OVERRIDE_PIECE_TRUST_PENALTY)} for them and ${trustChangeWord(ENGINE_CONFIG.OVERRIDE_WITNESS_TRUST_PENALTY)} for each witness`,
        },
      ],
      actions: [
        {
          id: 'replan',
          label: 'Choose another order',
          kind: 'primary',
          run: act.replan,
        },
        {
          id: 'force',
          label: `Force ${pending.san}`,
          kind: 'danger',
          run: act.override,
        },
      ],
    };
  }
  if (s.phase === 'succession_spectate') {
    return {
      ...BASE,
      id: 'succession',
      tone: 'bad',
      kicker: 'Dismissed',
      title: 'The King takes command',
      body: 'You have lost the army. Watch the rest of the match from the sidelines.',
      quote: s.dialogueCue?.eventKind === 'dismissal' ? line : null,
      actions: [
        { id: 'step', label: 'Next move', kind: 'primary', run: act.step },
        {
          id: 'ff',
          label: 'Skip to the end',
          kind: 'plain',
          run: act.fastForward,
        },
      ],
    };
  }
  if (s.phase === 'game_over' || s.phase === 'rout') {
    return {
      ...BASE,
      id: 'over',
      tone: s.winScore > 50 && !s.dismissed ? 'good' : 'neutral',
      kicker: 'Match over',
      title: outcomeTitle(s),
      body: 'The field is quiet. Review the record in the chat windows.',
      actions:
        act.exit === undefined
          ? []
          : [
              {
                id: 'exit',
                label: 'Return to hub',
                kind: 'primary',
                run: act.exit,
              },
            ],
    };
  }
  return null;
}

export function arenaNotice(
  s: Snapshot,
  roster: readonly ObservationPiece[],
  nameOf: (id: string, role: string) => string,
  line: string | null,
  inCheck: boolean,
): ArenaPrompt | null {
  const cue = s.dialogueCue;
  if (cue?.eventKind === 'quiet_quit') {
    const seen = roster.find((r) => r.id === cue.pieceId);
    const who = nameOf(cue.pieceId, seen?.role ?? 'A piece');
    return {
      ...BASE,
      id: `quiet-${String(s.ply)}-${cue.san}`,
      tone: 'warn',
      kicker: 'Quiet compliance',
      title: `${who} obeyed without heart`,
      body: `${cue.san} was played, but effort was held back.`,
      quote: line,
      pieceId: cue.pieceId,
      facts: seen === undefined ? [] : [{ label: 'Trust', value: seen.trust }],
      actions: [],
      optional: true,
    };
  }
  if (inCheck) {
    return {
      ...BASE,
      id: `check-${String(s.ply)}`,
      tone: 'bad',
      kicker: 'Check',
      title: 'Your King is in check',
      body: 'The next order must get the King out of danger.',
      actions: [],
      optional: true,
    };
  }
  if (s.ply <= 1 && s.phase === 'playing') {
    return {
      ...BASE,
      id: 'opening',
      tone: 'neutral',
      kicker: 'Take command',
      title: 'Give your first order',
      body: 'Select one of your pieces, then a lit square. They may refuse.',
      actions: [],
      optional: true,
    };
  }
  return null;
}

export type MatchView = 'arena' | 'classic';
const VIEW_KEY = 'kings.match.view';

export function loadMatchView(): MatchView {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'classic'
      ? 'classic'
      : 'arena';
  } catch {
    return 'arena';
  }
}

export function saveMatchView(view: MatchView): void {
  try {
    window.localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Preference is optional.
  }
}

export function cueFollowsMove(kind: DialogueCue['eventKind']): boolean {
  return (
    kind === 'compliant' ||
    kind === 'heroic' ||
    kind === 'quiet_quit' ||
    kind === 'override'
  );
}

export function cueTone(kind: DialogueCue['eventKind']): Tone {
  if (kind === 'compliant') return 'neutral';
  if (kind === 'heroic') return 'good';
  return kind === 'refusal' || kind === 'quiet_quit' ? 'warn' : 'bad';
}

/** A refusal is logged only once answered, so show it on the piece now. */
export function withPendingMood(
  pieces: readonly PresentationPiece[],
  pending: PendingVerdict | null,
): readonly PresentationPiece[] {
  if (pending === null) return pieces;
  const mood = pending.verdict === 'MORAL_REFUSAL' ? 'defiant' : 'mutinous';
  return pieces.map((p) => (p.id === pending.actor.id ? { ...p, mood } : p));
}
