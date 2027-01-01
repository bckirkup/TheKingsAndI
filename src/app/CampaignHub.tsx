import { useEffect, useState } from 'react';

import { bootstrapRoster } from './careerBootstrap';
import {
  loadCareerPack,
  pickerWorldIds,
  saveWorldChoice,
} from './worldPreference';
import { worldSetName } from './worldChrome';
import { WorldChrome } from './WorldChromeBanner';
import { CAMPAIGN_CONFIG } from '../orchestration/campaignConfig';
import {
  evaluateReinstatement,
  leaderAbilityTrustFromMatches,
} from '../orchestration/campaignPolicy';
import { narratorIntro, renderNotice } from '../narrative';
import type { NarrativePack, NarrativeWorldId } from '../narrative/packLoader';
import { CareerRepository } from '../persistence';
import type {
  ActRecord,
  CampaignRecord,
  CareerRecord,
  StoredPieceState,
} from '../persistence';

export interface CampaignHubProps {
  readonly onStartMatch: (input: {
    readonly career: CareerRecord;
    readonly act: ActRecord;
    readonly campaign: CampaignRecord;
    readonly roster: StoredPieceState[];
    readonly matchIndex: number;
    readonly seed: number;
    readonly leaderAbilityTrust: number;
  }) => void;
  readonly onViewDebrief: (campaignId: string) => void;
  readonly onOpenStudio: () => void;
  readonly onOpenTable: () => void;
  readonly onOpenArena: () => void;
  readonly onResumeMatch?: () => void;
  readonly onSave?: () => void;
  readonly onNewCareer?: () => void;
  readonly onReplayIntro?: () => void;
  readonly onReplayScene?: () => void;
  readonly resumeAvailable?: boolean;
  readonly lastSavedAt?: string | null;
  readonly reloadToken?: number;
}

function readPack(): { pack: NarrativePack | null; error: string | null } {
  try {
    return { pack: loadCareerPack(), error: null };
  } catch (cause) {
    return {
      pack: null,
      error: cause instanceof Error ? cause.message : 'World pack failed.',
    };
  }
}

export function CampaignHub({
  onStartMatch,
  onViewDebrief,
  onOpenStudio,
  onOpenTable,
  onOpenArena,
  onResumeMatch,
  onSave,
  onNewCareer,
  onReplayIntro,
  onReplayScene,
  resumeAvailable = false,
  lastSavedAt = null,
  reloadToken = 0,
}: CampaignHubProps): JSX.Element {
  const [loading, setLoading] = useState(true);
  const [career, setCareer] = useState<CareerRecord | null>(null);
  const [act, setAct] = useState<ActRecord | null>(null);
  const [campaign, setCampaign] = useState<CampaignRecord | null>(null);
  const [roster, setRoster] = useState<StoredPieceState[]>([]);
  const [matchCount, setMatchCount] = useState(0);
  const [targetMatches, setTargetMatches] = useState<number>(
    CAMPAIGN_CONFIG.MIN_CAMPAIGN_MATCHES,
  );
  const [reinstatementOffered, setReinstatementOffered] = useState(false);
  const [packState, setPackState] = useState(readPack);
  const pack = packState.pack;
  const packError = packState.error;

  const chooseWorld = (worldId: NarrativeWorldId): void => {
    saveWorldChoice(worldId);
    setPackState(readPack());
  };

  useEffect(() => {
    setLoading(true);
    const repo = new CareerRepository();
    void (async () => {
      await repo.init();
      const existing = await repo.loadActiveCampaign();
      if (existing !== null) {
        setCareer(existing.career);
        setAct(existing.act);
        setCampaign(existing.campaign);
        setRoster(existing.roster);
        setMatchCount(existing.matchCount);
        setTargetMatches(existing.campaign.targetMatches);
        const matches = await repo.listMatches(existing.campaign.id);
        const lastMatch = matches.at(-1);
        if (
          existing.act.playerSuspended &&
          lastMatch !== undefined &&
          evaluateReinstatement(existing.roster, lastMatch.audit.meanTrustDelta)
        ) {
          setReinstatementOffered(true);
        }
        setLoading(false);
        return;
      }

      const worldId = pack?.worldId ?? 'military';
      const { roster: freshRoster, identities } = bootstrapRoster(
        42,
        undefined,
        worldId,
      );
      const created = await repo.createCareer({
        seed: 42,
        roster: freshRoster,
        identities,
        targetMatches,
      });
      setCareer(created.career);
      setAct(created.act);
      setCampaign(created.campaign);
      setRoster(created.roster);
      setMatchCount(0);
      setLoading(false);
    })();
  }, [reloadToken]);

  if (packError !== null || pack === null) {
    return (
      <section className="campaign-hub" role="alert">
        <div className="campaign-hub__hero">
          <div className="campaign-hub__hero-inner">
            <p className="campaign-hub__brand">The Kings and I</p>
            <p className="campaign-hub__tagline">{packError}</p>
          </div>
        </div>
      </section>
    );
  }

  if (loading || career === null || campaign === null || act === null) {
    return (
      <section className="campaign-hub" aria-busy="true">
        <div className="campaign-hub__hero">
          <div className="campaign-hub__hero-inner">
            <p className="campaign-hub__brand">The Kings and I</p>
            <p className="campaign-hub__tagline">Loading campaign…</p>
          </div>
        </div>
      </section>
    );
  }

  const campaignComplete = matchCount >= campaign.targetMatches;
  const matchesPromise = new CareerRepository();
  const intro = narratorIntro({
    act: act.appointmentIndex,
    mandate: act.kingTauAbil,
    worldId: pack.worldId,
  });
  const firstMatchNotice =
    matchCount === 0
      ? renderNotice('firstRefusal.explainer', {}, pack.worldId)
      : null;
  const suspensionNotice = act.playerSuspended
    ? renderNotice('suspension', {}, pack.worldId)
    : null;
  const reinstatementNotice = reinstatementOffered
    ? renderNotice('reinstatement.offer', {}, pack.worldId)
    : null;

  return (
    <section className="campaign-hub">
      <div className="campaign-hub__hero">
        <div className="campaign-hub__hero-inner">
          <h1 className="campaign-hub__brand">The Kings and I</h1>
          <WorldChrome pack={pack} />
          <p className="campaign-hub__tagline">{intro}</p>
          <p className="campaign-hub__meta">
            Act {act.appointmentIndex} · Kings remaining {act.kingsRemaining} ·
            Match {matchCount}/{campaign.targetMatches}
          </p>
          <p className="campaign-hub__note">
            Opponent: {act.opponentArchetype} commander. Career seed{' '}
            {career.seed}.
          </p>
          <p className="shell-status">
            {lastSavedAt === null
              ? 'Career is kept on this device.'
              : `Last saved ${lastSavedAt}.`}
            {resumeAvailable ? ' An unfinished match can be resumed.' : ''}
          </p>

          <label className="campaign-hub__world">
            World{' '}
            <select
              aria-label="World"
              value={pack.worldId}
              onChange={(event) => {
                const next = pickerWorldIds().find(
                  (id) => id === event.target.value,
                );
                if (next === undefined) {
                  throw new Error(
                    `Unknown narrative world id "${event.target.value}".`,
                  );
                }
                chooseWorld(next);
              }}
            >
              {pickerWorldIds().map((id) => (
                <option key={id} value={id}>
                  {worldSetName(id)}
                </option>
              ))}
            </select>
          </label>

          {matchCount === 0 ? (
            <label className="campaign-hub__length">
              Campaign length{' '}
              <select
                value={targetMatches}
                onChange={(event) => {
                  const next = Number.parseInt(event.target.value, 10);
                  setTargetMatches(next);
                  void (async () => {
                    const repo = new CareerRepository();
                    await repo.init();
                    await repo.updateCampaignTarget(campaign.id, next);
                    setCampaign({ ...campaign, targetMatches: next });
                  })();
                }}
              >
                {Array.from(
                  {
                    length:
                      CAMPAIGN_CONFIG.MAX_CAMPAIGN_MATCHES -
                      CAMPAIGN_CONFIG.MIN_CAMPAIGN_MATCHES +
                      1,
                  },
                  (_, index) => CAMPAIGN_CONFIG.MIN_CAMPAIGN_MATCHES + index,
                ).map((count) => (
                  <option key={count} value={count}>
                    {count} matches
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {firstMatchNotice !== null ? (
            <div className="campaign-hub__notice">
              <p>
                <strong>{firstMatchNotice.title}.</strong>{' '}
                {firstMatchNotice.body}
              </p>
            </div>
          ) : null}

          {reinstatementNotice !== null ? (
            <div className="campaign-hub__reinstatement">
              <p>
                <strong>{reinstatementNotice.title}.</strong>{' '}
                {reinstatementNotice.body}
              </p>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  void (async () => {
                    const repo = new CareerRepository();
                    await repo.init();
                    await repo.reinstatePlayer(act.id);
                    setReinstatementOffered(false);
                    setAct({ ...act, playerSuspended: false });
                  })();
                }}
              >
                Accept reinstatement
              </button>
            </div>
          ) : null}

          {suspensionNotice !== null && !reinstatementOffered ? (
            <p className="campaign-hub__suspended">
              {suspensionNotice.title}. {suspensionNotice.body}
            </p>
          ) : null}

          <div className="campaign-hub__actions">
            {resumeAvailable && onResumeMatch !== undefined ? (
              <button
                type="button"
                className="btn btn--primary"
                onClick={onResumeMatch}
              >
                Resume match
              </button>
            ) : null}
            {!campaignComplete ? (
              <button
                type="button"
                className={resumeAvailable ? 'btn' : 'btn btn--primary'}
                disabled={
                  resumeAvailable ||
                  (act.playerSuspended && !reinstatementOffered)
                }
                onClick={() => {
                  void (async () => {
                    const repo = matchesPromise;
                    await repo.init();
                    const matches = await repo.listMatches(campaign.id);
                    const leaderAbilityTrust =
                      leaderAbilityTrustFromMatches(matches);
                    onStartMatch({
                      career,
                      act,
                      campaign,
                      roster,
                      matchIndex: matchCount + 1,
                      seed: career.seed ^ ((matchCount + 1) * 1_000_003),
                      leaderAbilityTrust,
                    });
                  })();
                }}
              >
                {matchCount === 0 ? 'Begin first match' : 'Play next match'}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => onViewDebrief(campaign.id)}
              >
                View campaign debrief
              </button>
            )}
            {onSave === undefined ? null : (
              <button type="button" className="btn" onClick={onSave}>
                Save career
              </button>
            )}
            {onReplayIntro === undefined ? null : (
              <button type="button" className="btn" onClick={onReplayIntro}>
                Replay opening
              </button>
            )}
            {onReplayScene === undefined ? null : (
              <button type="button" className="btn" onClick={onReplayScene}>
                Replay appointment
              </button>
            )}
            {onNewCareer === undefined ? null : (
              <button type="button" className="btn" onClick={onNewCareer}>
                New career
              </button>
            )}
          </div>
          <details className="campaign-hub__workshop">
            <summary>Workshop</summary>
            <div className="campaign-hub__actions">
              <button type="button" className="btn" onClick={onOpenArena}>
                Arena exhibition
              </button>
              <button type="button" className="btn" onClick={onOpenStudio}>
                Piece studio
              </button>
              <button type="button" className="btn" onClick={onOpenTable}>
                Table mock
              </button>
            </div>
          </details>
        </div>
      </div>
    </section>
  );
}
