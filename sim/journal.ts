import { digest } from '../src/core/digest';
import { createSeededRandom } from '../src/core/random';
import {
  extractMoveFeatures,
  type LivingBoard,
  type MoveIntent,
  type Side,
} from '../src/chess';
import {
  appendJournalEntry,
  optionsForMove,
  OVERRIDE_OPTIONS,
  type AgentIdentity,
  type JournalEntry,
  type Option,
} from '../src/orchestration/journal';
import {
  projectMoveObservation,
  projectOverrideObservation,
  type HeadlessLeaderPort,
  type Observation,
} from '../src/orchestration';
import type { HeadlessMoveChoice } from '../src/orchestration/headlessMatch';
import {
  legalScoredMoves,
  type LeaderContext,
  type LeaderPolicy,
} from './leaders';

export type {
  AgentIdentity,
  DecisionKind,
  JournalEntry,
  Option,
} from '../src/orchestration/journal';
export {
  appendJournalEntry,
  DISENGAGE,
  humanAgent,
  optionsForMove,
  OVERRIDE_OPTIONS,
} from '../src/orchestration/journal';

export interface JournalAgentRequest {
  readonly observation: Observation;
  readonly observationDigest: string;
  readonly options: readonly Option[];
  readonly agent: AgentIdentity;
  readonly scriptedChoice?: number;
  readonly decisionIndex?: number;
}

/**
 * A decision may carry a per-entry `rationale` (journal-only; no reducer may
 * read it — ADR 0062 §2). A bare number is shorthand for `{chosen: number}`.
 */
export interface JournalDecision {
  readonly chosen?: number;
  readonly rationale?: string;
}

export type JournalDecisionResult = number | JournalDecision | undefined;

export function decisionChoice(result: JournalDecisionResult): {
  chosen: number | undefined;
  rationale: string | undefined;
} {
  if (typeof result === 'number' || result === undefined) {
    return { chosen: result, rationale: undefined };
  }
  return { chosen: result.chosen, rationale: result.rationale };
}

export interface JournalAgent {
  readonly identity: AgentIdentity;
  readonly scripted?: boolean;
  decide(request: JournalAgentRequest): JournalDecisionResult;
}

export interface JournalOptions {
  readonly agent: JournalAgent;
  readonly match: number;
  readonly entries: JournalEntry[];
  readonly rationale?: string;
  /**
   * ADR 0063 §3 — scripted NPC policies to score each ask against, recorded on
   * the entry so containment is computed from the journal alone. Each sampler
   * is asked ENVELOPE_DRAWS times with derived PRNGs (seeded by style +
   * decisionIndex + draw), so the match stream is untouched and the envelope
   * approximates a stochastic style's choice support, not one lucky draw.
   */
  readonly envelopeSamplers?: readonly {
    readonly style: string;
    readonly policy: LeaderPolicy;
    /** The seat's leader context minus `ply` (filled per ask). */
    readonly context: Omit<LeaderContext, 'ply'>;
  }[];
}

function selectedIndex(
  options: readonly Option[],
  choice: HeadlessMoveChoice | undefined,
): number | undefined {
  if (choice === undefined) return undefined;
  return options.findIndex(
    (option) => option.kind === 'move' && option.san === choice.san,
  );
}

export function scriptedAgent(id = 'scripted'): JournalAgent {
  return {
    scripted: true,
    identity: {
      id,
      promptVersion: 'none',
      optionSetVersion: 'v1',
    },
    decide(request) {
      return request.scriptedChoice;
    },
  };
}

function choiceForSan(
  board: LivingBoard,
  side: Side,
  san: string,
): HeadlessMoveChoice | undefined {
  const intent = board
    .legalMoves()
    .find(
      (candidate: MoveIntent) =>
        board.pieceAt(candidate.from)?.side === side &&
        extractMoveFeatures(board, candidate).san === san,
    );
  if (intent === undefined) return undefined;
  const mover = board.pieceAt(intent.from);
  if (mover === undefined) return undefined;
  return {
    moverId: mover.id,
    intent,
    san,
  };
}

export function recordedAgent(
  responses: Readonly<Record<string, number>>,
  id = 'recorded',
  strict = false,
): JournalAgent {
  return {
    identity: { id, promptVersion: 'recorded', optionSetVersion: 'v1' },
    scripted: false,
    decide(request) {
      const response = responses[`${request.observationDigest}+${id}`];
      if (response === undefined && strict) {
        throw new Error(
          `Missing recorded response decisionIndex=${request.decisionIndex ?? 'unknown'}.`,
        );
      }
      return response;
    },
  };
}

function validChoice(
  choice: number | undefined,
  options: readonly Option[],
): choice is number {
  return choice !== undefined && choice >= 0 && choice < options.length;
}

/**
 * Envelope sampling runs on a per-style derived stream (ADR 0062 §4).
 * Stochastic policies are sampled `ENVELOPE_DRAWS` times per ask so the
 * envelope approximates a style's choice *support*, not one lucky draw.
 */
const ENVELOPE_DRAWS = 3;

function envelopeRandom(style: string, decisionIndex: number, draw: number) {
  return createSeededRandom(
    Number.parseInt(
      digest(`envelope:${style}:${decisionIndex}:${draw}`).slice(0, 8),
      16,
    ),
  );
}

function moveEnvelope(
  options: JournalOptions,
  board: LivingBoard,
  side: Side,
  ply: number,
  refusedSans: ReadonlySet<string> | undefined,
  optionSet: readonly Option[],
  innerChoice: HeadlessMoveChoice | undefined,
  decisionIndex: number,
): number[] | undefined {
  const samplers = options.envelopeSamplers;
  // Envelope is the NPC coverage set for the *measured* seat (ADR 0063 §3).
  // Without style samplers there is nothing to cover against — do not stamp a
  // singleton of the resident pick (that would mark every scripted opponent
  // ask as "enveloped" and dilute containment rates when both seats journal).
  if (samplers === undefined || samplers.length === 0) {
    return undefined;
  }
  const indices = new Set<number>();
  // The resident policy's own live pick is enveloped by observation: an NPC
  // style actually chose it under the real stream (ADR 0063 §3).
  const innerIndex = selectedIndex(optionSet, innerChoice);
  if (innerIndex !== undefined && innerIndex >= 0) indices.add(innerIndex);
  // One legal-scored-move computation shared by every style's draws — the
  // feature extraction is the expensive part, and policies are pure over it.
  const moves = legalScoredMoves(board).filter(
    (move) => refusedSans?.has(move.features.san) !== true,
  );
  for (const sampler of samplers) {
    for (let draw = 0; draw < ENVELOPE_DRAWS; draw += 1) {
      const choice = sampler.policy.chooseMove(
        board,
        moves,
        envelopeRandom(sampler.style, decisionIndex, draw),
        { ...sampler.context, ply },
      );
      if (choice === undefined) continue;
      const mover = board.pieceAt(choice.intent.from);
      if (mover === undefined || mover.side !== side) continue;
      const index = selectedIndex(optionSet, {
        moverId: mover.id,
        intent: choice.intent,
        san: choice.features.san,
        ...(choice.leaderImpliedBias === undefined
          ? {}
          : { leaderImpliedBias: choice.leaderImpliedBias }),
      });
      if (index !== undefined && index >= 0) indices.add(index);
    }
  }
  return indices.size === 0
    ? undefined
    : [...indices].sort((left, right) => left - right);
}

function overrideEnvelope(
  options: JournalOptions,
  ply: number,
  innerOverride: boolean | undefined,
  decisionIndex: number,
): number[] | undefined {
  const samplers = options.envelopeSamplers;
  const indices = new Set<number>();
  if (innerOverride !== undefined) indices.add(innerOverride ? 0 : 1);
  if (samplers === undefined || samplers.length === 0) {
    return indices.size === 0 ? undefined : [...indices].sort((a, b) => a - b);
  }
  for (const sampler of samplers) {
    for (let draw = 0; draw < ENVELOPE_DRAWS; draw += 1) {
      const override = sampler.policy.shouldOverride(
        envelopeRandom(sampler.style, decisionIndex, draw),
        { ...sampler.context, ply },
      );
      indices.add(override === true ? 0 : 1);
    }
  }
  return [...indices].sort((left, right) => left - right);
}

export function createJournallingLeader(
  inner: HeadlessLeaderPort,
  options: JournalOptions,
): HeadlessLeaderPort {
  const scripted = options.agent.scripted === true;
  // Per-agent ask index for authored dumps/responses (ADR 0062). Journal entry
  // order stays global; decisionIndex must not advance when the other seat
  // journals into the same array.
  let askIndex = 0;
  const record = (
    observation: Observation,
    optionSet: readonly Option[],
    choice: number | undefined,
    fallbackChoice: number | undefined,
    at: JournalEntry['at'],
    envelope?: readonly number[],
    decisionRationale?: string,
  ): number => {
    const resolved = validChoice(choice, optionSet) ? choice : fallbackChoice;
    const chosen = validChoice(choice, optionSet) ? choice : -1;
    const rationale = decisionRationale ?? options.rationale;
    appendJournalEntry({
      entries: options.entries,
      at,
      observation,
      options: optionSet,
      chosen,
      agent: options.agent.identity,
      ...(rationale === undefined ? {} : { rationale }),
      resolvedBy: validChoice(choice, optionSet) ? 'agent' : 'fallback',
      ...(envelope === undefined
        ? {}
        : {
            envelope,
            envelopeStyles: (options.envelopeSamplers ?? []).map(
              (sampler) => sampler.style,
            ),
          }),
    });
    askIndex += 1;
    return resolved ?? -1;
  };
  return {
    async chooseMove(board, side, random, ply, refusedSans, context) {
      if (context === undefined) {
        throw new Error(
          'Journalling leader requires MoveAskContext with the live own-side roster.',
        );
      }
      const observation = projectMoveObservation({
        board,
        side,
        ply,
        roster: context.roster,
      });
      const optionSet = optionsForMove(board, side).filter(
        (option) =>
          option.san === undefined || refusedSans?.has(option.san) !== true,
      );
      const scriptedMove = scripted
        ? await inner.chooseMove(board, side, random, ply, refusedSans, context)
        : undefined;
      const scriptedChoice = selectedIndex(optionSet, scriptedMove);
      const observationDigest = digest(observation);
      const decisionIndex = askIndex;
      const decision = decisionChoice(
        options.agent.decide({
          observation,
          observationDigest,
          options: optionSet,
          agent: options.agent.identity,
          decisionIndex,
          ...(scriptedChoice === undefined ? {} : { scriptedChoice }),
        }),
      );
      const agentChoice = decision.chosen;
      let fallback: HeadlessMoveChoice | undefined = scriptedMove;
      if (!validChoice(agentChoice, optionSet)) {
        fallback ??= await inner.chooseMove(
          board,
          side,
          random,
          ply,
          refusedSans,
          context,
        );
      }
      const envelope = moveEnvelope(
        options,
        board,
        side,
        ply,
        refusedSans,
        optionSet,
        fallback,
        decisionIndex,
      );
      const chosen = record(
        observation,
        optionSet,
        agentChoice,
        selectedIndex(optionSet, fallback),
        { match: options.match, ply, kind: 'move', side },
        envelope,
        decision.rationale,
      );
      if (chosen < 0) return fallback;
      const selected = optionSet[chosen];
      if (selected?.kind !== 'move' || selected.san === undefined)
        return undefined;
      // A model-selected SAN has no NPC policy bias; only the scripted SAN reuses it.
      return fallback?.san === selected.san
        ? fallback
        : choiceForSan(board, side, selected.san);
    },
    shouldOverride(random, ply, context) {
      if (context === undefined) return inner.shouldOverride(random, ply);
      const observation = projectOverrideObservation({
        board: context.board,
        side: context.side,
        ply,
        roster: context.roster,
        refusingPieceId: context.pieceId,
        candidateSan: context.san,
        objectionStrength: context.objectionStrength,
      });
      const scriptedOverride = scripted
        ? inner.shouldOverride(random, ply, context)
        : undefined;
      const scriptedChoice =
        scriptedOverride === undefined ? undefined : scriptedOverride ? 0 : 1;
      const observationDigest = digest(observation);
      const decisionIndex = askIndex;
      const decision = decisionChoice(
        options.agent.decide({
          observation,
          observationDigest,
          options: OVERRIDE_OPTIONS,
          agent: options.agent.identity,
          decisionIndex,
          ...(scriptedChoice === undefined ? {} : { scriptedChoice }),
        }),
      );
      const agentChoice = decision.chosen;
      const fallback =
        scriptedOverride === undefined
          ? inner.shouldOverride(random, ply, context)
          : scriptedOverride;
      const envelope = overrideEnvelope(options, ply, fallback, decisionIndex);
      const chosen = record(
        observation,
        OVERRIDE_OPTIONS,
        agentChoice,
        fallback ? 0 : 1,
        { match: options.match, ply, kind: 'override', side: context.side },
        envelope,
        decision.rationale,
      );
      // Walk-away consequences are not modelled at the override ask yet.
      return chosen === 0;
    },
  };
}

export interface JournalMetrics {
  readonly decisionCount: number;
  readonly abstentionRate: number;
  readonly disengageSelectionRate: number;
  readonly overrideRate: number;
}

export function journalMetrics(
  entries: readonly JournalEntry[],
): JournalMetrics {
  const decisions = entries.length;
  const abstentions = entries.filter((entry) => entry.chosen < 0).length;
  const disengagements = entries.filter(
    (entry) =>
      entry.chosen >= 0 && entry.options[entry.chosen]?.kind === 'disengage',
  ).length;
  const overrides = entries.filter(
    (entry) => entry.at.kind === 'override' && entry.chosen === 0,
  ).length;
  return {
    decisionCount: decisions,
    abstentionRate: abstentions / Math.max(1, decisions),
    disengageSelectionRate: disengagements / Math.max(1, decisions),
    overrideRate:
      overrides /
      Math.max(
        1,
        entries.filter((entry) => entry.at.kind === 'override').length,
      ),
  };
}

export function createReplayAgent(
  journal: readonly JournalEntry[],
): JournalAgent & { readonly consumed: () => number } {
  let cursor = 0;
  const agent: JournalAgent & { readonly consumed: () => number } = {
    consumed: () => cursor,
    identity: journal[0]?.agent ?? {
      id: 'replay',
      promptVersion: 'replay',
      optionSetVersion: 'v1',
    },
    scripted: false,
    decide(request) {
      const entry = journal[cursor];
      if (entry === undefined) {
        throw new Error(`Missing journal entry decisionIndex=${cursor}.`);
      }
      if (digest(request.observation) !== entry.observationDigest) {
        throw new Error(
          `Journal observation digest mismatch decisionIndex=${entry.decisionIndex}.`,
        );
      }
      cursor += 1;
      return entry.chosen;
    },
  };
  return agent;
}

export async function replayJournal<T>(
  journal: readonly JournalEntry[],
  replay: (agent: JournalAgent) => Promise<T>,
): Promise<T> {
  const agent = createReplayAgent(journal);
  const result = await replay(agent);
  if (agent.consumed() !== journal.length) {
    throw new Error(
      `Replay did not consume decisionIndex=${agent.consumed()}.`,
    );
  }
  return result;
}
