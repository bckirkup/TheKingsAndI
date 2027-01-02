import { canonicalJson } from '../core/canonicalJson';
import {
  matchAuditProse,
  renderNotice,
  type NarratedOutcome,
} from '../narrative';
import { loadCareerPack } from './worldPreference';
import { WorldChrome } from './WorldChromeBanner';
import type { MatchRecord, MatchResult } from '../persistence';
import type { PieceRole } from '../psychology';

export interface MatchAuditScreenProps {
  readonly match: MatchRecord;
  readonly onContinue: () => void;
}

const OUTCOME_BY_RESULT: Readonly<Record<MatchResult, NarratedOutcome>> = {
  WIN: 'WIN',
  LOSS: 'LOSS',
  DRAW: 'DRAW',
  ROUT: 'ROUT',
  DISMISSED: 'DISMISSED',
  ABANDONED: 'ABANDONED',
};

export function MatchAuditScreen({
  match,
  onContinue,
}: MatchAuditScreenProps): JSX.Element {
  let pack;
  try {
    pack = loadCareerPack();
  } catch (cause) {
    return (
      <section className="match-audit-screen" role="alert">
        <h1>World pack unavailable</h1>
        <p>{cause instanceof Error ? cause.message : 'World pack failed.'}</p>
      </section>
    );
  }
  const gap = match.audit.boardQuality - match.audit.executionFidelity * 100;

  const roleOf: Record<string, PieceRole> = {};
  for (const piece of match.rosterSnapshot) roleOf[piece.id] = piece.role;
  const prose = matchAuditProse({
    worldId: pack.worldId,
    result: OUTCOME_BY_RESULT[match.result],
    boardQuality: match.audit.boardQuality,
    executionFidelity: match.audit.executionFidelity,
    overrideCount: match.audit.overrideCount,
    desertionCount: match.audit.desertionCount,
    refusalCount: match.audit.refusalCount,
    promotionCount: match.audit.promotionCount,
    events: match.events,
    roleOf,
  });

  return (
    <section className="match-audit-screen">
      <h1>Match {match.matchIndex} audit</h1>
      <WorldChrome pack={pack} />
      <p className="match-audit-screen__result">Result: {match.result}</p>
      {prose.findings.length === 0 ? (
        <p>
          {renderNotice('audit.empty', {}, pack.worldId).title}.{' '}
          {renderNotice('audit.empty', {}, pack.worldId).body}
        </p>
      ) : null}

      <div className="narration-audit">
        <h2 className="narration-audit__headline">{prose.headline}</h2>
        {prose.paragraphs.map((paragraph) => (
          <p key={paragraph} className="narration-audit__paragraph">
            {paragraph}
          </p>
        ))}
        <ul className="narration-audit__findings">
          {prose.findings.map((finding) => (
            <li key={finding}>{finding}</li>
          ))}
        </ul>
      </div>

      <table className="debrief-screen__table">
        <tbody>
          <tr>
            <th>Board quality</th>
            <td>{match.audit.boardQuality.toFixed(1)} cp</td>
          </tr>
          <tr>
            <th>Execution fidelity</th>
            <td>{(match.audit.executionFidelity * 100).toFixed(0)}%</td>
          </tr>
          <tr>
            <th>Gap (diagnosis)</th>
            <td>{gap.toFixed(1)}</td>
          </tr>
          <tr>
            <th>Refusals</th>
            <td>{match.audit.refusalCount}</td>
          </tr>
          <tr>
            <th>Overrides</th>
            <td>{match.audit.overrideCount}</td>
          </tr>
          <tr>
            <th>Desertions</th>
            <td>{match.audit.desertionCount}</td>
          </tr>
          <tr>
            <th>Quiet quits</th>
            <td>{match.audit.quietQuitCount}</td>
          </tr>
          <tr>
            <th>Promotions</th>
            <td>{match.audit.promotionCount}</td>
          </tr>
          <tr>
            <th>Trust delta</th>
            <td>{match.audit.meanTrustDelta.toFixed(1)}</td>
          </tr>
        </tbody>
      </table>

      <div className="campaign-hub__actions">
        {match.journal !== undefined && match.journal.length > 0 ? (
          <button
            type="button"
            className="btn"
            onClick={() => {
              const payload = canonicalJson({
                journal: match.journal,
                seed: match.seed,
                determinismId: match.engineDeterminismId ?? match.determinismId,
              });
              const blob = new Blob([`${payload}\n`], {
                type: 'application/json',
              });
              const url = URL.createObjectURL(blob);
              const anchor = document.createElement('a');
              anchor.href = url;
              anchor.download = `journal-match-${match.matchIndex}.json`;
              anchor.click();
              URL.revokeObjectURL(url);
            }}
          >
            Download decision journal
          </button>
        ) : null}
        <button type="button" className="btn" onClick={onContinue}>
          Continue
        </button>
      </div>
    </section>
  );
}
