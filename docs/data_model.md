# Data Model & Persistence

_Status: partially implemented. Dexie careers/acts/campaigns/matches/piece
tables are live in `src/persistence/`. Field names and ranges follow
`docs/spec/psychology-engine.reference.ts`, which is normative. Sections below
that describe ADR 0035 three-channel credence or an engine audit stream are
**target schema**, not the current on-disk shape — see
`docs/adr/IMPLEMENTATION_STATUS.md`. Prefer `src/persistence/types.ts` and
`src/persistence/db.ts` when answering “what ships today.”_

---

## 1. Entities

```ts
type PieceId = string;          // uuid v4, immutable for the piece's whole life
type Role = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';

interface PieceIdentity {       // never changes
  id: PieceId;
  name: string;                 // "Aethelgard"
  bornInMatch: number;
  originRole: Role;             // role at creation (a promoted pawn keeps 'P' here)
  traits: TraitVector;          // Θ_i, immutable
}

interface PieceState {          // evolves; snapshot per match, persisted per campaign
  id: PieceId;
  role: Role;                   // current role (promotion mutates this)
  E_i: number;                  // experience, 1..100
  T_i: number;                  // trust in leader, -100..100
  M_i: number;                  // morale, 0..100
  B_i: number;                  // betrayal / disillusionment, 0..100
  dyadicAffinity: Record<PieceId, number>;      // A_{i,j}, sparse, asymmetric
  classPrestige: Record<Role, number>;          // C_{i,role}, PER PIECE
  status: 'ACTIVE' | 'CAPTURED' | 'DESERTED' | 'BENCHED' | 'FIRED';
}

interface Roster {
  id: string;
  campaignId: string | null;
  pieces: PieceId[];
  createdAt: number;
}

interface MatchRecord {
  id: string;
  campaignId: string | null;
  seed: number;                 // RNG seed — required for replay
  rosterSnapshot: PieceState[]; // state at match start
  intents: PlayerIntent[];      // what the player asked for, incl. refused asks
  events: MatchEvent[];         // canonical log; audits fold over this
  result: 'WIN' | 'LOSS' | 'DRAW' | 'ABANDONED';
  engineConfig: { dMin: number; dMax: number; deterministic: boolean };
  determinismId: string;        // engine + version + settings (ADR 0020)
  insightRounds: RoundDigest[]; // one per barrier, in ply then round order
  psychConfigVersion: string;   // which ENGINE_CONFIG the match was played under
  schemaVersion: number;
}

/**
 * The replay-triage record of ADR 0034 §8. On a divergence, matching digests
 * with diverging events say the psychology diverged; a diverging digest says the
 * engine did, and names the ply.
 */
interface RoundDigest {
  ply: number;
  round: number;                // 0-based; a dependent query opens the next one
  digest: string;               // core/digest over the ordered InsightBundle
}

interface CampaignRecord {
  id: string;
  matches: string[];            // MatchRecord ids, ordered
  cultureDrift: CultureDriftPoint[];   // one per match, derived + cached
  firings: { pieceId: PieceId; matchIndex: number }[];
}
```

`KING_EXPOSED_TURN_CEDED` is appended when a desertion withdrawal unblocks the
deserting side's own attacker, leaving the opposing King attacked while that
side remains to move. The deserting side cedes the remainder of its turn so the
exposed side can answer the discovered check; the event records the cause
without changing rout semantics.

**Class prestige is per piece, not per roster.** The reference implementation
stores `classPrestige` on each `PieceState` keyed by role, so every piece holds
its own prejudices and only updates them from events it witnessed. That is 6
integers × 16 pieces — trivial storage, and much better behavior than a shared
matrix (a Rook who never saw the sacrifice should not inherit the gratitude).
Engagement factor `η_i` is deliberately **not** persisted here: it is derived
from the most recent verdict (see `psychology_engine.md` §10.7).

## 2. Identity rules (decision-sensitive)

Rules 1 and 3 are **decided** (ADR 0009); rule 2 remains as specified.

1. **Capture is not death.** A captured piece is removed for that match and
   returns for the next one carrying durable cost: `B_i` trauma, its own trust
   loss, and the trust loss of everyone who watched. `pain_i` in the desertion
   calculation grows with `B_i`, so a piece spent repeatedly becomes
   progressively more likely to walk off (`docs/desertion_model.md`). `status`
   still distinguishes `BENCHED` (reference: `T -= 30`) from `FIRED`
   (SRS: `T := -100`), and adds `DESERTED` for a piece that quit mid-match.
2. **Promotion:** a promoted pawn keeps `id`, `traits`, and all bonds, but its
   `role` changes → it now benefits from Queen-class prestige while remembering
   pawn-class solidarity. This is deliberately the most interesting narrative
   engine in the game and should not be simplified away.
3. **Roster grows a bench over time** (ADR 0009). The playing 16 is drawn from
   a larger roster that accumulates across the campaign, which makes *selection*
   a leadership act distinct from benching-as-punishment. Pieces have outcome
   preferences — they like winning, hate losing, and really hate being taken —
   and those preferences are the primary between-match writers of `T_i`.

## 2b. Structural decisions (D49–D51)

These schema decisions are expensive to retrofit and are recorded here for
orientation:

- **D49 is resolved by ADR 0035.** Credence is trust in *someone*: with
  symmetric psychology (D5) and persistent rosters, the relationship account is
  keyed by leader:
  `credence: Record<LeaderId, { benev: number; abil: number }>`. Each piece
  also has an identity-seeded disposition prior, while `B_i` remains global
  damage.
- **D50 is resolved by ADR 0036.** The audit (ADR 0018) and the trust-farming
  detector (ADR 0019) persist true evaluations in a **separate audit stream**
  with no code path from the psychology loader. The stream is droppable, so the
  boundary holds at rest as well as at runtime without making it required for
  play.
- **D51 is resolved (ADR 0021):** `PieceState` stays **uniform** — the King
  carries the same fields. What differs is his attention mask (unpruned, because
  he appears at the tips of every line), his evaluation profile (own safety *is*
  the objective function), and the interpretation of his credence, which is the
  player's **mandate** rather than a willingness to obey. No royal special-casing
  in the reducers.

## 3. Dexie schema (v1 draft)

```ts
db.version(1).stores({
  pieceIdentities: 'id',
  pieceStates:     'id, status',   // dyadicAffinity + classPrestige stored inline
  rosters:         'id, campaignId',
  matches:         'id, campaignId, schemaVersion',
  campaigns:       'id',
  settings:        'key',
});
```

Rules:

- **Never** store derived aggregates as the only copy: audits, drift vectors,
  and archetype classifications are folds over `matches[].events` and are cached
  with the fold's version tag so they can be invalidated on formula changes.
- Every record carries `schemaVersion`; migrations are forward-only and tested
  with fixture databases (`tests/fixtures/db-v*.json`).
- Schema v5 keeps live `pieceIdentities` / `pieceStates` as the active career
  only. Starting a new career archives the previous career’s pieces in
  `careerPieceArchives` and clears the live tables so reused starting IDs
  cannot overwrite the old roster or leave conscripts behind.
- Blob budget: a 40-ply match log is a few KB; a 20-match campaign is well
  under 1 MB. No pruning needed at MVP, but cap event log growth from
  `PSYCH_DELTA` spam by batching per-ply deltas into one event per piece.

## 3b. Career, acts, and content packs (ADR 0023)

The **career** is the top-level save entity: up to three acts, one king each,
ending when no king will appoint the player. Roster identities persist across
acts within a career and, as legacy history, across careers.

```ts
Career    { id, seed, acts: ActId[], outcome }
Act       { id, careerId, kingId, matches: MatchId[], terminalState }
Recruit   // on joining, seeded — never naive:
          //   τ_abil  ← leader's record
          //   τ_benev ← roster appraisal via rumor (ADR 0016)
```

Bench cap ≈ 32 identities. Depth is only safe because reputation transfers; see
ADR 0023 §2 and the *roster laundering* detector.

Content packs are data, not code:
`ContentPack { themeTokens, nounMap, dialogue, epilogues }`, bound to
role-abstract situation keys that never name board objects.

## 3c. World-scale identity (ADR 0026)

Pieces are members of a **community**, not contents of a save file. Identity,
provenance, and retirement state must be serializable and portable from day one,
whether or not a registry ever ships (D72).

```ts
PieceIdentity {
  id, name, provenance: LeaderId[],   // everyone it has ever served
  disposition,                        // identity-seeded stable prior
  trauma,                             // global damage across ALL commanders
  retired: boolean,                   // permanent; the only permanent loss
  credence: Map<LeaderId, {benev, abil}>   // relationship accounts
}
CaptureRecord { pieceId, byLeaderId, byPieceId, servingLeaderId, matchId }
MatchRecord   { ..., seed, determinismId }   // replay-verifiable (ADR 0026 §6)
AuditStream   { ..., provenance, determinismId, depth } // separate, droppable; never loaded by psychology (ADR 0036)
```

Capture is never permanent (ADR 0006); **retirement** is, and it is a world event
with an epilogue and a public record of contributing commanders.

## 3d. World lifespan (ADR 0029)

A `World` is created for a curriculum and **ends with it**; pieces do not outlive
it. Only claims about the *player* are portable.

```ts
World { id, kind: 'cohort'|'lan'|'solo', curriculumId, createdAt, endsAt,
        disposition: 'archive'|'discard' }
Certificate { playerId, worldId, findings,      // from the audit, not attendance
              seed, eventLogRef, determinismId } // replay-verifiable
```

Pool size relative to curriculum length is a calibration knob: it sets what a
burned piece actually costs.

## 4. Roster export format (Phase 2)

Canonical JSON (sorted keys, no floats beyond 3 decimals) + detached Ed25519
signature. Purpose is *provenance for bragging rights*, not real anti-cheat —
a local-first client can always be tampered with. State that explicitly in the
UI rather than implying a security guarantee we cannot deliver.

```json
{
  "format": "living-chess/roster@1",
  "exportedAt": 1780000000,
  "publicKey": "base64...",
  "roster": { "...": "canonicalized Roster + PieceState[] + PieceIdentity[]" },
  "signature": "base64..."
}
```

## 5. Telemetry & privacy (exec-lab track)

- Default: **all data stays local.** No analytics, no account required.
- Exec-lab facilitators need export: a CSV/JSON debrief bundle per participant,
  produced client-side, with no names or emails collected by the app itself.
- If Phase 3 adds cloud sync, participant data must be opt-in per session and
  documented in a data-handling note — this materially affects whether the
  product can be sold into corporate/government training (see D12).
