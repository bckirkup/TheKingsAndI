import {
  lineFor,
  type CredenceReading,
  type DialogueCue,
} from './authoredProvider';
import {
  DIALOGUE_LINES,
  allSituationKeys,
  dialogueLinesFor,
  type SituationKey,
} from './dialogueTree';
import { DEFAULT_WORLD_ID, shippedPackWorldIds } from './packLoader';
import type { PieceRole } from '../psychology';

/**
 * Coverage is the product risk (ADR 0004 §2, `docs/llm_integration.md`):
 * undercover the space and pieces fall silent or repeat, which reads as
 * cheapness. This validator is the CI guard — every reachable situation key has
 * enough non-empty leaves, and a piece does not repeat itself on consecutive
 * plies within a match.
 */

export const MINIMUM_VARIANTS_PER_SITUATION = 20;

export interface CoverageReport {
  readonly ok: boolean;
  readonly situationCount: number;
  readonly issues: readonly string[];
}

function coverageIssuesFor(worldId: string): {
  readonly keys: readonly SituationKey[];
  readonly issues: readonly string[];
} {
  const issues: string[] = [];
  const keys = allSituationKeys(worldId);
  const linesByKey =
    worldId === DEFAULT_WORLD_ID ? DIALOGUE_LINES : dialogueLinesFor(worldId);
  for (const key of keys) {
    const lines = linesByKey[key];
    if (lines === undefined || lines.length < MINIMUM_VARIANTS_PER_SITUATION) {
      issues.push(
        `${worldId} ${key}: ${lines?.length ?? 0} variants (< ${MINIMUM_VARIANTS_PER_SITUATION})`,
      );
      continue;
    }
    if (lines.some((line) => line.trim().length === 0)) {
      issues.push(`${worldId} ${key}: has an empty leaf`);
    }
  }
  return { keys, issues };
}

/** Every reachable situation key has enough non-empty leaves (6.3). */
export function validateNarrationCoverage(worldId?: string): CoverageReport {
  if (worldId !== undefined) {
    const report = coverageIssuesFor(worldId);
    return {
      ok: report.issues.length === 0,
      situationCount: report.keys.length,
      issues: report.issues,
    };
  }
  const issues: string[] = [];
  let situationCount = 0;
  for (const shipped of shippedPackWorldIds()) {
    const report = coverageIssuesFor(shipped);
    situationCount = report.keys.length;
    issues.push(...report.issues);
  }
  return { ok: issues.length === 0, situationCount, issues };
}

/** All situation keys the game can voice; the bound coverage is checked against. */
export function reachableSituationKeys(
  worldId: string = DEFAULT_WORLD_ID,
): readonly SituationKey[] {
  return allSituationKeys(worldId);
}

/**
 * The longest run of consecutive plies (for one piece, one situation) that
 * produce an identical line. A value of 1 means no line repeats back-to-back —
 * the "no repetition within a match" property (`narrative-llm` skill).
 */
export function longestConsecutiveRepeat(input: {
  readonly cue: DialogueCue;
  readonly pieceRole: PieceRole;
  readonly trust: number;
  readonly seed: number;
  readonly plies: number;
  readonly credence?: CredenceReading;
}): number {
  let longest = 1;
  let runLength = 0;
  let previous: string | null = null;
  for (let ply = 1; ply <= input.plies; ply += 1) {
    const line = lineFor({
      cue: input.cue,
      pieceRole: input.pieceRole,
      trust: input.trust,
      ply,
      seed: input.seed,
      ...(input.credence === undefined ? {} : { credence: input.credence }),
    });
    runLength = previous !== null && line === previous ? runLength + 1 : 1;
    longest = Math.max(longest, runLength);
    previous = line;
  }
  return longest;
}
