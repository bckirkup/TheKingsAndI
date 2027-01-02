# Static text inventory

Every place the project needs pre-authored text, and where that text now lives.
Rule (ADR 0004): the shipped package never calls a model — every string below
is committed data, expanded and selected deterministically.

## In-world text (pack corpus — `src/narrative/packs/<worldId>/`)

Shipped packs: `military`, `medieval`, `corporate`, `classic_purist`,
`regimental_1776`, `classic_staunton`. Each directory carries the same files.
Situation keys stay role-abstract; packs rename nouns and lines only.

| Text | File | Consumer | Status |
|---|---|---|---|
| Dialogue stems (22 situation keys × ≥7 stems × 6 roles; `{role}` expands through that pack's noun map) | `dialogue.json` | `dialogueTree.ts` → `lineFor` in MatchScreen | Live |
| Situation coverage (≥20 expanded/key) | `dialogueTree.generated.json` | `coverage.ts` CI check | Live |
| Narrator introductions (act × mandate × 3 variants) | `intros.json` | `narratorIntro`, `narratorIntroVariants` | Live |
| Terminal epilogues (5 × default+acts, dismissal ×2 readings) | `epilogues.json` | `epilogueFor`, `EPILOGUE_BY_TERMINAL`, DebriefScreen | Live |
| Fixed communications (dismissal, suspension, reinstatement, career end, retirement, grace, free-agent decline, promotion, certificate, panels) | `notices.json` | `noticeFor`/`renderNotice` (narrative/notices.ts); screens land per notice | Data (accessible) |
| Commendation labels + citations (8 player, 4 facilitator) | `commendations.json` | `PLAYER_LABELS`, `commendationCitation` | Live |
| Squad name pool (≥48, pack-specific; existing careers keep stored names) | `names.json` | `squadNamesFor` in careerBootstrap | Live |
| Noun map (leader/roster/roles/domain/events/verdicts/stages) | `nounMap.json` | `nounMapFor`; the schema every pack must cover | Data (accessible) |
| Appointment scene beats | `scene.json` | `SCENE_COPY` → first-run / replay scene | Live (military pack) |
| In-app help topics | `help.json` | `HELP_COPY` → Help panel | Live (military pack) |
| Opening gathering stills, captions, film and score paths | `introSequence.json` | `INTRO_SEQUENCE` → intro surface | Live (military pack; film and synthesized score shipped) |

### Role nouns by pack

| Pack | King | Queen | Rook | Bishop | Knight | Pawn |
|---|---|---|---|---|---|---|
| military | Colonel | Tanker | Gunner | Chaplain | Paratrooper | Rifleman |
| medieval | Suzerain | Consort | Castellan | Confessor | Errant | Levy |
| corporate | Chair | Director | Facilities Lead | Counsel | Courier | Associate |
| classic_purist | King | Queen | Rook | Bishop | Knight | Pawn |
| classic_staunton | Lord Blacksquare | Aunt Honoria | Brigadier Wall | Very Reverend Drift | Gussie Finch-Hatton | Under-Footman |
| regimental_1776 | Colonel Brass | Major Mercy | Sergeant Flint | Chaplain Smite | Cornet Quick | Private Still |

## Authored prose (TS constants, presentation-only per ADR 0001)

| Text | File | Notes |
|---|---|---|
| Audit headlines + outcome clauses | `src/narrative/audit.ts` | `OUTCOME_HEADLINE`/`OUTCOME_CLAUSE`, `matchAuditProse`, `campaignDebriefProse`, `channelReading`, `triggerClause` (desertion cause), `cascadeFindings`, `sacrificeFinding` |
| Credence bands | `src/narrative/authoredProvider.ts` | `credenceBand`, `trustBand`, deterministic `pickVariant` |
| Trait-leakage scan phrases | `src/narrative/traitLeakage.ts` | The banned disposition list — CI over every shipped pack JSON |

## UI copy (JSX — stays with its components)

| Text | File |
|---|---|
| Refusal/override/desertion/quiet-quit panels + divergence explainer | `src/ui/panels/VerdictPanels.tsx` |
| Phase labels, succession coda, rout panel | `src/app/MatchScreen.tsx` |
| Campaign hub tagline, suspension notice, reinstatement offer, save/resume/new career | `src/app/CampaignHub.tsx` |
| Session chrome, confirm leave/new career | `src/app/App.tsx`, `src/ui/shell/` |
| Debrief section headers, certificate button | `src/app/DebriefScreen.tsx` |

Panel and screen copy is keyed, canonical text — candidates to converge into
`notices.json` as screens land (the pack already holds the canonical notices).

## Human-facing documents (`docs/`)

| Text | File |
|---|---|
| Facilitator kit (opening script, closing script, debrief template, cohort narrative template) | `docs/facilitator/` |
| Pack onboarding manuals (military, medieval, corporate, classic/purist) | `docs/onboarding/` |
| This inventory | `docs/text_inventory.md` |

## Situation keys

`event.situation`, assigned by `situationFor` in `authoredProvider.ts`:

- `refusal.low_trust`, `refusal.expendable`, `refusal.able_uncared`, `refusal.no_faith`
- `override.forced`, `override.able_uncared`
- `desertion.mutiny`, `desertion.after_override`, `desertion.after_casualty`, `desertion.despair`
- `quiet_quit.compliance`
- `compliant.order`, `compliant.fatalistic`
- `heroic.sacrifice`
- `rout.cascade`
- `dismissal.censure`
- `capture.taken`, `capture.struck`
- `promotion.attained`
- `victory.close`, `defeat.close`
- `mourning.fallen`
