# Informative opponent default: style-vs-style as a balancing instrument

Branch work that makes headless AI-vs-AI informative for Layer 1 balance
work. Fake engine throughout; absolute rates are relative comparisons only.

## What changed

1. **Default opponent is `tyrannical`.** `pnpm sim` and `pnpm sim:sweep` no
   longer silently face `random`. `--opponent=` remains available everywhere
   that records win score. Constant: `DEFAULT_OPPONENT` in `sim/cli.ts`.
2. **Matched plain-chess control.** `plain_chess_win_delta` / matched-skill
   horizon already passed `blackLeader: options.opponent`; this pass documents
   the contract in `sim/baseline.ts` and adds a sensitivity probe so the
   matched-strength defect from
   `docs/calibration/2026-08-18-rebaseline-on-the-fixed-harness.md` cannot
   regress silently. **Do not quote `plain_chess_win_delta` from runs that
   faced a different black leader than the psychology arm.**
3. **Shared move scoring.** Repetition penalty, pawn-advance weight, and
   style-shaped capture risk live in `src/orchestration/moveScoring.ts` and
   are used by both `sim/leaders.ts` (white) and `chooseOpponentMove` (black /
   GUI). Capture-risk weights for `tyrannical` / `supportive` match the white
   harness (`2` / `25`). The harness always injects the rich move chooser for
   black; archetype override insistence for the five `OpponentArchetype`
   styles keeps the historical `overrideRefusals: archetype === 'tyrannical'`
   path so the punishing peer does not soften to white's 85% override rate.

## Recipe

```bash
pnpm sim --matches=20 --campaign=20 --leader=<style> --opponent=tyrannical \
  --engine=fake --seed=<0|7>
```

Styles: `supportive`, `tyrannical`, `random`, `pure_tactician` (oracle).
Contrast cell: `supportive` vs `--opponent=random` at seed 0.

## Results vs punishing peer (`--opponent=tyrannical`)

| leader | seed | win | W/D/L | desertion_match | attrition | mean_trust_final | LI | control_win (matched) |
|---|---:|---:|---|---:|---:|---:|---:|---:|
| supportive | 0 | 100.0 | 20/0/0 | 0.000 | 0.000 | 95.72 | 65.99 | 67.50 |
| supportive | 7 | 97.5 | 19/1/0 | 0.000 | 0.000 | 96.57 | 65.66 | 62.50 |
| tyrannical | 0 | 72.5 | 12/5/3 | 0.150 | 0.250 | −28.90 | 7.84 | 45.00 |
| tyrannical | 7 | 80.0 | 13/6/1 | 0.200 | 0.375 | −29.59 | 8.77 | 47.50 |
| random | 0 | 60.0 | 7/10/3 | 0.650 | 0.500 | −24.47 | 4.67 | 22.50 |
| random | 7 | 62.5 | 8/9/3 | 0.650 | 0.438 | −21.65 | 6.85 | 30.00 |
| pure_tactician | 0 | 77.5 | 13/5/2 | 0.150 | 0.250 | −30.16 | 8.84 | 50.00 |
| pure_tactician | 7 | 70.0 | 8/12/0 | 0.400 | 0.313 | −28.47 | 6.30 | 47.50 |

### Old-default contrast

| cell | win | W/D/L | attrition | mean_trust_final |
|---|---:|---|---:|---:|
| supportive vs `random` (seed 0) | 100.0 | 20/0/0 | 0.000 | 94.92 |

Against `random`, win score is saturated for kind command (same reading as the
2026-08-18 instrument defect). Against `tyrannical`, win score, attrition, and
trust all order the styles:

- **Win score:** supportive (~99) > tyrannical (~76) > pure_tactician (~74) >
  random (~61). No four-way 100.00 tie.
- **Attrition:** supportive 0 < tyrannical ~0.31 < random ~0.47. Warm rooms keep
  their roster; cold and policy-less rooms do not.
- **Trust / LI:** supportive ends near +96 / LI ~66; cruel and oracle styles end
  near −25…−30 / LI ~5–9.

## Reading against the 2026-08-18 thin-opponent table

The 2026-08-18 re-baseline measured `--opponent=tyrannical` through the thin
`chooseOpponentMove` path (capture risk `0.5`, no repetition / pawn terms,
always-override). This pass shares white's risk `2` and chess-truth terms, so
**absolute win scores are not comparable to that table**. Direction is the
same: warm command outscores cruelty, and the policy-less control is worst.
Fake-engine supportive still saturates near 100 and trips `no-dilemma` against
its matched control — that is a known fake-engine ceiling, not a return of the
random-opponent artifact (attrition and trust still separate).

## Before / after (instrument)

| instrument | before | after |
|---|---|---|
| `pnpm sim` default opponent | `random` | `tyrannical` |
| `pnpm sim:sweep` default opponent | `random` | `tyrannical` |
| plain-chess black leader | matched to `options.opponent` (already) | same, documented + probed |
| black move scoring | thin heuristic in `leaderPolicy.ts` | shared `moveScoring.ts` with white |
| black tyrannical override | always (archetype path) | always (archetype path preserved) |

## Caveats

- Fake engine only. Do not quote these win rates as chess strength.
- No open D-number was closed. Defaults implement the already-documented honest
  sweep condition from ADR 0063 / the 2026-08-27 coverage note.
- World/season pairings still choose styles explicitly; they never relied on the
  CLI default.
- Follow-up hardening after review: per-agent journal `decisionIndex` (authored
  dumps stay seat-local), non-adaptive rich black moves use the raw port so they
  do not enter the shared journal, and campaign/shard `simPolicyId`
  (`shared-opponent-scoring-v1`) rejects silent resume across the thin→shared
  chooser boundary.
