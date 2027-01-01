import { useCallback, useEffect, useRef, useState } from 'react';

import { ArenaExhibition } from './ArenaExhibition';
import { CampaignHub } from './CampaignHub';
import { bootstrapRoster } from './careerBootstrap';
import { DebriefScreen } from './DebriefScreen';
import { MatchAuditScreen } from './MatchAuditScreen';
import { MatchScreen } from './MatchScreen';
import { RosterScreen } from './RosterScreen';
import {
  clearInProgressMatch,
  inProgressMatchIsCurrent,
  loadInProgressMatch,
  nextCareerSeed,
  readLastSavedAt,
  readShellFlag,
  saveInProgressMatch,
  SHELL_SETTING,
  stampSavedAt,
  writeShellFlag,
  type InProgressMatchRecord,
} from './sessionStore';
import { TableMockScreen } from './TableMockScreen';
import { ThemeProvider } from './ThemeProvider';
import { ThemeSliceScreen } from './ThemeSliceScreen';
import { loadCareerPack } from './worldPreference';
import { finalizeCampaignIfComplete } from '../orchestration/campaignFinalize';
import type { MatchSessionCheckpoint } from '../orchestration/matchSession';
import { HELP_COPY, INTRO_SEQUENCE, SCENE_COPY } from '../narrative';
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
import type { ChatLine } from '../ui/arena/model';
import { ConfirmDialog } from '../ui/shell/ConfirmDialog';
import { HelpPanel } from '../ui/shell/HelpPanel';
import { IntroSequence } from '../ui/shell/IntroSequence';
import { SceneSetter } from '../ui/shell/SceneSetter';
import { SessionChrome } from '../ui/shell/SessionChrome';
import { selectPlayerSquad } from './squadCareer';

type AppScreen =
  | { readonly kind: 'boot' }
  | { readonly kind: 'intro' }
  | { readonly kind: 'scene' }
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
      readonly checkpoint?: MatchSessionCheckpoint;
      readonly localChat?: readonly ChatLine[];
    }
  | {
      readonly kind: 'matchAudit';
      readonly match: MatchRecord;
      readonly campaignId: string;
      readonly campaignComplete: boolean;
    }
  | { readonly kind: 'debrief'; readonly campaignId: string };

type ConfirmKind = 'leave-match' | 'new-career' | null;

export function App(): JSX.Element {
  const [screen, setScreen] = useState<AppScreen>(readBootScreen);
  const [repo] = useState(() => new CareerRepository());
  const [helpOpen, setHelpOpen] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmKind>(null);
  const [sceneBeat, setSceneBeat] = useState(0);
  const [resumeRecord, setResumeRecord] =
    useState<InProgressMatchRecord | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [hubReload, setHubReload] = useState(0);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const latestCheckpoint = useRef<MatchSessionCheckpoint | null>(null);
  const latestLocalChat = useRef<readonly ChatLine[]>([]);
  const [matchCanCheckpoint, setMatchCanCheckpoint] = useState(true);
  const screenRef = useRef(screen);
  screenRef.current = screen;

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = (): void => setReducedMotion(query.matches);
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === '?' || event.key === 'F1') {
        event.preventDefault();
        setHelpOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const refreshResumeState = useCallback(async (): Promise<void> => {
    await repo.init();
    const inProgress = await loadInProgressMatch(repo);
    setResumeRecord(inProgress);
    setLastSavedAt(await readLastSavedAt(repo));
  }, [repo]);

  useEffect(() => {
    if (screen.kind !== 'boot') return;
    void (async () => {
      await repo.init();
      const introSeen = await readShellFlag(repo, SHELL_SETTING.introSeen);
      await refreshResumeState();
      const workshop = readWorkshopScreen();
      if (workshop !== null) {
        setScreen(workshop);
        return;
      }
      setScreen(introSeen ? { kind: 'hub' } : { kind: 'intro' });
    })();
  }, [refreshResumeState, repo, screen.kind]);

  const markIntroSeen = (): void => {
    void (async () => {
      await repo.init();
      await writeShellFlag(repo, SHELL_SETTING.introSeen, true);
    })();
  };

  const persistCareer = (): void => {
    void (async () => {
      await repo.init();
      const stamp = await stampSavedAt(repo);
      setLastSavedAt(stamp);
      setSaveNotice('Career saved on this device.');
    })();
  };

  const persistMatch = useCallback(
    (checkpoint: MatchSessionCheckpoint): void => {
      latestCheckpoint.current = checkpoint;
      const current = screenRef.current;
      if (current.kind !== 'match') return;
      const record: InProgressMatchRecord = {
        version: 1,
        careerId: current.career.id,
        actId: current.act.id,
        campaignId: current.campaign.id,
        matchIndex: current.matchIndex,
        seed: current.seed,
        opponentArchetype: current.act.opponentArchetype,
        roster: current.roster,
        initialLineup: current.initialLineup,
        identities: current.identities,
        matches: current.matches,
        rosterPreamble: current.rosterPreamble,
        checkpoint,
        localChat: latestLocalChat.current,
      };
      void (async () => {
        await repo.init();
        await saveInProgressMatch(repo, record);
        setResumeRecord(record);
        setLastSavedAt(await readLastSavedAt(repo));
      })();
    },
    [repo],
  );

  const rememberLocalChat = useCallback(
    (lines: readonly ChatLine[]): void => {
      latestLocalChat.current = lines;
      if (
        latestCheckpoint.current !== null &&
        screenRef.current.kind === 'match'
      ) {
        persistMatch(latestCheckpoint.current);
      }
    },
    [persistMatch],
  );

  const resumeMatch = (record: InProgressMatchRecord): void => {
    void (async () => {
      await repo.init();
      const stored = await loadInProgressMatch(repo);
      const active = await repo.loadActiveCampaign();
      const matches =
        active === null ? [] : await repo.listMatches(active.campaign.id);
      const stale =
        stored === null ||
        active === null ||
        !inProgressMatchIsCurrent(stored, {
          careerId: active.career.id,
          actId: active.act.id,
          campaignId: active.campaign.id,
          matchCount: matches.length,
        }) ||
        record.careerId !== stored.careerId ||
        record.matchIndex !== stored.matchIndex;
      if (stale || stored === null || active === null) {
        await clearInProgressMatch(repo);
        setResumeRecord(null);
        setScreen({ kind: 'hub' });
        setHubReload((value) => value + 1);
        return;
      }
      setScreen({
        kind: 'match',
        career: active.career,
        act: active.act,
        campaign: active.campaign,
        roster: [...stored.roster],
        initialLineup: stored.initialLineup,
        identities: stored.identities,
        matches: stored.matches,
        matchIndex: stored.matchIndex,
        seed: stored.seed,
        rosterPreamble: stored.rosterPreamble,
        checkpoint: stored.checkpoint,
        localChat: stored.localChat ?? [],
      });
      latestLocalChat.current = stored.localChat ?? [];
    })();
  };

  const leaveMatchToHub = (abandon: boolean): void => {
    void (async () => {
      await repo.init();
      if (abandon) {
        await clearInProgressMatch(repo);
        setResumeRecord(null);
      } else if (
        screenRef.current.kind === 'match' &&
        latestCheckpoint.current !== null
      ) {
        persistMatch(latestCheckpoint.current);
      }
      setConfirm(null);
      setScreen({ kind: 'hub' });
      setHubReload((value) => value + 1);
    })();
  };

  const startNewCareer = (): void => {
    void (async () => {
      await repo.init();
      await clearInProgressMatch(repo);
      const seed = await nextCareerSeed(repo);
      const worldId = loadCareerPack().worldId;
      const { roster, identities } = bootstrapRoster(seed, undefined, worldId);
      await repo.createCareer({
        seed,
        roster,
        identities,
      });
      await stampSavedAt(repo);
      setResumeRecord(null);
      setConfirm(null);
      setHubReload((value) => value + 1);
      setScreen({ kind: 'hub' });
    })();
  };

  const showChrome =
    screen.kind !== 'boot' &&
    screen.kind !== 'intro' &&
    screen.kind !== 'scene';

  return (
    <ThemeProvider>
      {showChrome ? (
        <SessionChrome
          onHelp={() => setHelpOpen(true)}
          {...(screen.kind === 'hub' || screen.kind === 'match'
            ? {
                onSave: () => {
                  if (
                    screen.kind === 'match' &&
                    latestCheckpoint.current !== null
                  ) {
                    persistMatch(latestCheckpoint.current);
                    setSaveNotice(
                      matchCanCheckpoint
                        ? 'Match saved on this device.'
                        : 'Saved the last settled position. An order still being judged is not saved.',
                    );
                    return;
                  }
                  persistCareer();
                },
              }
            : {})}
          {...(screen.kind === 'match'
            ? { onLeave: () => setConfirm('leave-match') }
            : {})}
        />
      ) : null}

      {saveNotice !== null &&
      (screen.kind === 'hub' || screen.kind === 'match') ? (
        <p className="shell-status" role="status">
          {saveNotice}
        </p>
      ) : null}

      {screen.kind === 'boot' ? (
        <section className="shell-screen" aria-busy="true">
          <div className="shell-screen__inner">
            <p className="shell-screen__kicker">The Kings and I</p>
            <h1 className="shell-screen__title">Loading</h1>
          </div>
        </section>
      ) : null}

      {screen.kind === 'intro' ? (
        <IntroSequence
          copy={INTRO_SEQUENCE}
          reducedMotion={reducedMotion}
          onSkip={() => {
            setSceneBeat(0);
            setScreen({ kind: 'scene' });
          }}
          onFinished={() => {
            setSceneBeat(0);
            setScreen({ kind: 'scene' });
          }}
        />
      ) : null}

      {screen.kind === 'scene' ? (
        <SceneSetter
          copy={SCENE_COPY}
          beatIndex={sceneBeat}
          onBeatIndex={setSceneBeat}
          onSkip={() => {
            markIntroSeen();
            setScreen({ kind: 'hub' });
            setHubReload((value) => value + 1);
          }}
          onFinished={() => {
            markIntroSeen();
            setScreen({ kind: 'hub' });
            setHubReload((value) => value + 1);
          }}
        />
      ) : null}

      {screen.kind === 'hub' ? (
        <CampaignHub
          reloadToken={hubReload}
          resumeAvailable={resumeRecord !== null}
          lastSavedAt={lastSavedAt}
          onResumeMatch={() => {
            if (resumeRecord !== null) resumeMatch(resumeRecord);
          }}
          onSave={persistCareer}
          onNewCareer={() => setConfirm('new-career')}
          onReplayIntro={() => setScreen({ kind: 'intro' })}
          onReplayScene={() => {
            setSceneBeat(0);
            setScreen({ kind: 'scene' });
          }}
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
        <ThemeSliceScreen
          onBack={() => {
            void refreshResumeState().then(() => {
              setScreen({ kind: 'hub' });
              setHubReload((value) => value + 1);
            });
          }}
        />
      ) : null}

      {screen.kind === 'arena' ? (
        <ArenaExhibition
          onExit={() => {
            void refreshResumeState().then(() => {
              setScreen({ kind: 'hub' });
              setHubReload((value) => value + 1);
            });
          }}
        />
      ) : null}

      {screen.kind === 'table' ? (
        <TableMockScreen
          onBack={() => {
            void refreshResumeState().then(() => {
              setScreen({ kind: 'hub' });
              setHubReload((value) => value + 1);
            });
          }}
        />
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
              latestCheckpoint.current = null;
              latestLocalChat.current = [];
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
          {...(screen.checkpoint === undefined
            ? {}
            : { checkpoint: screen.checkpoint })}
          {...(screen.localChat === undefined
            ? {}
            : { initialLocalChat: screen.localChat })}
          chromeOwnsLeave
          onCheckpoint={persistMatch}
          onLocalChat={rememberLocalChat}
          onCanCheckpoint={setMatchCanCheckpoint}
          onExit={() => setConfirm('leave-match')}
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
              await clearInProgressMatch(repo);
              setResumeRecord(null);
              latestCheckpoint.current = null;
              latestLocalChat.current = [];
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

      {helpOpen ? (
        <HelpPanel
          copy={HELP_COPY}
          onClose={() => setHelpOpen(false)}
          onReplayIntro={() => {
            setHelpOpen(false);
            if (screen.kind === 'match' && latestCheckpoint.current !== null) {
              persistMatch(latestCheckpoint.current);
            }
            setScreen({ kind: 'intro' });
          }}
          onReplayScene={() => {
            setHelpOpen(false);
            if (screen.kind === 'match' && latestCheckpoint.current !== null) {
              persistMatch(latestCheckpoint.current);
            }
            setSceneBeat(0);
            setScreen({ kind: 'scene' });
          }}
        />
      ) : null}

      {confirm === 'leave-match' ? (
        <ConfirmDialog
          title="Leave this match?"
          body="Save the unfinished match and return to the campaign table, or abandon the unfinished match. Finished matches stay on the career record."
          confirmLabel="Save and leave"
          extraLabel="Abandon match"
          cancelLabel="Stay"
          onConfirm={() => leaveMatchToHub(false)}
          onExtra={() => leaveMatchToHub(true)}
          onCancel={() => setConfirm(null)}
        />
      ) : null}

      {confirm === 'new-career' ? (
        <ConfirmDialog
          title="Start a new career?"
          body="A new appointment begins with a fresh roster. The previous career stays stored on this device. An unfinished match will be cleared."
          confirmLabel="Start new career"
          cancelLabel="Keep current career"
          onConfirm={startNewCareer}
          onCancel={() => setConfirm(null)}
        />
      ) : null}
    </ThemeProvider>
  );
}

function readBootScreen(): AppScreen {
  if (typeof window === 'undefined') return { kind: 'hub' };
  return { kind: 'boot' };
}

function readWorkshopScreen(): AppScreen | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get('arena') === '1') return { kind: 'arena' };
  if (params.get('table') === '1') return { kind: 'table' };
  if (params.get('studio') === '1') return { kind: 'studio' };
  return null;
}
