import { useState } from 'react';

import { ArenaExhibition } from './ArenaExhibition';
import { CampaignHub } from './CampaignHub';
import { DebriefScreen } from './DebriefScreen';
import { MatchAuditScreen } from './MatchAuditScreen';
import { MatchScreen } from './MatchScreen';
import { RosterScreen } from './RosterScreen';
import { TableMockScreen } from './TableMockScreen';
import { ThemeProvider } from './ThemeProvider';
import { ThemeSliceScreen } from './ThemeSliceScreen';
import { finalizeCampaignIfComplete } from '../orchestration/campaignFinalize';
import {
  CareerRepository,
  foldPieceServiceRecords,
  type ActRecord,
  type CampaignRecord,
  type CareerRecord,
  type MatchRecord,
  type PieceIdentityRecord,
  type PieceServiceRecord,
  type StoredPieceState,
} from '../persistence';
import type { MatchEvent } from '../psychology';
import { selectPlayerSquad } from './squadCareer';

type AppScreen =
  | { readonly kind: 'hub' }
  | { readonly kind: 'studio' }
  | { readonly kind: 'table' }
  | { readonly kind: 'arena' }
  | {
      readonly kind: 'roster';
      readonly career: CareerRecord;
      readonly act: ActRecord;
      readonly campaign: CampaignRecord;
      readonly roster: StoredPieceState[];
      readonly freeAgents: StoredPieceState[];
      readonly identities: readonly PieceIdentityRecord[];
      readonly serviceRecords: ReadonlyMap<string, PieceServiceRecord>;
      readonly matchIndex: number;
      readonly seed: number;
      readonly leaderAbilityTrust: number;
    }
  | {
      readonly kind: 'match';
      readonly career: CareerRecord;
      readonly act: ActRecord;
      readonly campaign: CampaignRecord;
      readonly roster: StoredPieceState[];
      readonly initialLineup: readonly StoredPieceState[];
      readonly identities: readonly PieceIdentityRecord[];
      readonly matches: readonly MatchRecord[];
      readonly matchIndex: number;
      readonly seed: number;
      readonly rosterPreamble: readonly MatchEvent[];
    }
  | {
      readonly kind: 'matchAudit';
      readonly match: MatchRecord;
      readonly campaignId: string;
      readonly campaignComplete: boolean;
    }
  | { readonly kind: 'debrief'; readonly campaignId: string };

export function App(): JSX.Element {
  const [screen, setScreen] = useState<AppScreen>(readInitialScreen);
  const [repo] = useState(() => new CareerRepository());

  return (
    <ThemeProvider>
      {screen.kind === 'hub' ? (
        <CampaignHub
          onStartMatch={(input) => {
            void (async () => {
              await repo.init();
              const freeAgents = await repo.listFreeAgents();
              const matches = await repo.listMatches(input.campaign.id);
              const pieceIds = new Set([
                ...input.roster.map((piece) => piece.id),
                ...freeAgents.map((piece) => piece.id),
                ...matches.flatMap((match) =>
                  match.rosterSnapshot.map((piece) => piece.id),
                ),
              ]);
              const identities = await repo.getIdentities([...pieceIds]);
              setScreen({
                kind: 'roster',
                career: input.career,
                act: input.act,
                campaign: input.campaign,
                roster: input.roster,
                freeAgents,
                identities,
                serviceRecords: foldPieceServiceRecords(matches).records,
                matchIndex: input.matchIndex,
                seed: input.seed,
                leaderAbilityTrust: input.leaderAbilityTrust,
              });
            })();
          }}
          onViewDebrief={(campaignId) =>
            setScreen({ kind: 'debrief', campaignId })
          }
          onOpenStudio={() => setScreen({ kind: 'studio' })}
          onOpenTable={() => setScreen({ kind: 'table' })}
          onOpenArena={() => setScreen({ kind: 'arena' })}
        />
      ) : null}

      {screen.kind === 'studio' ? (
        <ThemeSliceScreen onBack={() => setScreen({ kind: 'hub' })} />
      ) : null}

      {screen.kind === 'arena' ? (
        <ArenaExhibition onExit={() => setScreen({ kind: 'hub' })} />
      ) : null}

      {screen.kind === 'table' ? (
        <TableMockScreen onBack={() => setScreen({ kind: 'hub' })} />
      ) : null}

      {screen.kind === 'roster' ? (
        <RosterScreen
          roster={screen.roster}
          freeAgents={screen.freeAgents}
          identities={screen.identities}
          serviceRecords={screen.serviceRecords}
          leaderAbilityTrust={screen.leaderAbilityTrust}
          onBack={() => setScreen({ kind: 'hub' })}
          onConfirm={(roster, preambleEvents) => {
            void (async () => {
              await repo.init();
              const matches = await repo.listMatches(screen.campaign.id);
              const selection = selectPlayerSquad({
                roster,
                identities: screen.identities,
                matches,
                match: screen.matchIndex,
                careerSeed: screen.career.seed,
              });
              await repo.saveRoster(selection.roster);
              setScreen({
                kind: 'match',
                career: screen.career,
                act: screen.act,
                campaign: screen.campaign,
                roster: [...selection.roster],
                initialLineup: selection.fielded.lineup.map((member) => ({
                  ...member.state,
                  status: 'ACTIVE' as const,
                })),
                identities: [...selection.identities],
                matches,
                matchIndex: screen.matchIndex,
                seed: screen.seed,
                rosterPreamble: [...preambleEvents, ...selection.events],
              });
            })();
          }}
        />
      ) : null}

      {screen.kind === 'match' ? (
        <MatchScreen
          seed={screen.seed}
          initialRoster={screen.roster}
          initialLineup={screen.initialLineup}
          matchIndex={screen.matchIndex}
          opponentArchetype={screen.act.opponentArchetype}
          rosterPreamble={screen.rosterPreamble}
          identities={screen.identities}
          matches={screen.matches}
          appointmentIndex={screen.act.appointmentIndex}
          kingTauAbil={screen.act.kingTauAbil}
          onMatchFinished={(result) => {
            void (async () => {
              await repo.init();
              const events = [...screen.rosterPreamble, ...result.events];
              const record = await repo.recordMatch({
                campaignId: screen.campaign.id,
                actId: screen.act.id,
                matchIndex: screen.matchIndex,
                seed: screen.seed,
                rosterSnapshot: screen.roster,
                rosterEnd: result.rosterEnd,
                identities: result.identities,
                events,
                engineAudit: result.engineAudit,
                engineDeterminismId: result.engineDeterminismId,
                journal: result.journal,
                winScore: result.winScore,
                result: result.result,
              });
              const matches = await repo.listMatches(screen.campaign.id);
              const act = await repo.getAct(screen.act.id);
              const finalized =
                act === undefined
                  ? null
                  : finalizeCampaignIfComplete({
                      matches,
                      campaignTarget: screen.campaign.targetMatches,
                      kingsRemaining: act.kingsRemaining,
                    });
              if (finalized !== null) {
                await repo.updateCampaignTerminal({
                  actId: screen.act.id,
                  careerId: screen.career.id,
                  terminalState: finalized.terminal,
                  careerOutcome: finalized.outcome,
                });
              }
              const campaignComplete =
                matches.length >= screen.campaign.targetMatches;
              setScreen({
                kind: 'matchAudit',
                match: record,
                campaignId: screen.campaign.id,
                campaignComplete,
              });
            })();
          }}
        />
      ) : null}

      {screen.kind === 'matchAudit' ? (
        <MatchAuditScreen
          match={screen.match}
          onContinue={() => {
            if (screen.campaignComplete) {
              setScreen({ kind: 'debrief', campaignId: screen.campaignId });
            } else {
              setScreen({ kind: 'hub' });
            }
          }}
        />
      ) : null}

      {screen.kind === 'debrief' ? (
        <DebriefScreen
          campaignId={screen.campaignId}
          onBack={() => setScreen({ kind: 'hub' })}
        />
      ) : null}
    </ThemeProvider>
  );
}

function readInitialScreen(): AppScreen {
  if (typeof window === 'undefined') return { kind: 'hub' };
  const params = new URLSearchParams(window.location.search);
  if (params.get('arena') === '1') return { kind: 'arena' };
  if (params.get('table') === '1') return { kind: 'table' };
  if (params.get('studio') === '1') return { kind: 'studio' };
  return { kind: 'hub' };
}
