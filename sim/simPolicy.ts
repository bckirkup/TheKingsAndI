/**
 * Harness move-selection / opponent-injection provenance.
 *
 * Complements engine `determinismId`: two runs with the same engine and
 * opponent *name* can still disagree if black's move chooser changed
 * (thin heuristic → shared leader scoring). Checkpoints and shard manifests
 * record this id so resume/aggregate cannot silently mix revisions.
 */
export const SIM_POLICY_ID = 'shared-opponent-scoring-v1' as const;

/** Checkpoints written before shared opponent scoring. */
export const LEGACY_SIM_POLICY_ID = 'thin-opponent-heuristic-v0' as const;

export type SimPolicyId = typeof SIM_POLICY_ID | typeof LEGACY_SIM_POLICY_ID;
