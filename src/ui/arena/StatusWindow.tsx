import type { ObservationPiece } from '../../orchestration/observation';
import type { PresentationPiece, ThemeManifest } from '../themeSlice/contract';
import { PieceArt } from './ArenaStage';
import { ArenaWindow } from './ArenaWindow';
import {
  armyStatus,
  bandLevel,
  notableBonds,
  sortRoster,
  themeOf,
  type FallenPiece,
  type NameLookup,
  type Side,
} from './model';
import type { ArenaSettings, PanelFrame } from './settings';

export interface StatusWindowProps {
  readonly config: ArenaSettings['status'];
  readonly onFrame: (patch: Partial<PanelFrame>) => void;
  readonly pieces: readonly PresentationPiece[];
  readonly roster: readonly ObservationPiece[];
  readonly fallen: readonly FallenPiece[];
  readonly manifest: ThemeManifest | null;
  readonly side: Side;
  readonly nameOf: NameLookup;
  readonly selectedId: string | null;
  readonly onSelect: (id: string | null) => void;
}

function Gauge({
  label,
  word,
}: {
  readonly label: string;
  readonly word: string;
}) {
  const { level, tone } = bandLevel(word);
  return (
    <div className="arena-gauge" data-tone={tone}>
      <span>{label}</span>
      <span className="arena-gauge__pips" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <i key={n} data-on={n <= level} />
        ))}
      </span>
      <b>{word}</b>
    </div>
  );
}

function UnitCard({
  props,
  piece,
}: {
  readonly props: StatusWindowProps;
  readonly piece: PresentationPiece;
}) {
  const own = piece.side === props.side;
  const seen = own ? props.roster.find((r) => r.id === piece.id) : undefined;
  const theme = themeOf(props.manifest, piece.role);
  const bonds = seen === undefined ? [] : notableBonds(seen);
  const classes = seen?.classHeat.filter((c) => c.heat !== 'neutral') ?? [];
  const peer = (id: string): string => {
    const found = props.pieces.find((q) => q.id === id);
    return found === undefined ? 'Unknown' : props.nameOf(found);
  };
  return (
    <div className="arena-unit">
      <div className="arena-unit__head">
        <span className="arena-portrait">
          <PieceArt
            piece={own ? piece : { ...piece, mood: 'idle' }}
            manifest={props.manifest}
          />
        </span>
        <div>
          <h3>{props.nameOf(piece)}</h3>
          <p className="arena-muted">
            {piece.role} · {piece.square}
            {own && theme !== undefined
              ? ` · ${theme.moods[piece.mood].badge}`
              : ''}
          </p>
          {own && theme !== undefined ? (
            <p className="arena-unit__tagline">{theme.tagline}</p>
          ) : null}
        </div>
      </div>
      {seen === undefined ? (
        <p className="arena-muted">
          Their loyalties are hidden. Judge them by what they do.
        </p>
      ) : (
        <>
          <Gauge label="Trust" word={seen.trust} />
          <Gauge label="Morale" word={seen.morale} />
          <Gauge label="Strain" word={seen.trauma} />
          {bonds.length + classes.length > 0 ? (
            <ul className="arena-bonds">
              {bonds.map((b) => (
                <li
                  key={b.peerId}
                  data-tone={b.heat === 'warm' ? 'good' : 'bad'}
                >
                  {b.heat} toward {peer(b.peerId)}
                </li>
              ))}
              {classes.map((c) => (
                <li key={c.role} data-tone={c.heat === 'warm' ? 'good' : 'bad'}>
                  {c.heat} toward {c.role}s
                </li>
              ))}
            </ul>
          ) : (
            <p className="arena-muted">No strong bonds or grudges yet.</p>
          )}
        </>
      )}
    </div>
  );
}

export function StatusWindow(props: StatusWindowProps): JSX.Element {
  const { config, pieces, roster, side } = props;
  const has = (s: (typeof config.sections)[number]) =>
    config.sections.includes(s);
  const army = armyStatus(roster, pieces, side);
  const selected = pieces.find((q) => q.id === props.selectedId && q.onBoard);
  const byId = new Map(roster.map((r) => [r.id, r]));
  return (
    <ArenaWindow title="Status" frame={config} onFrame={props.onFrame}>
      <div className="arena-status">
        {config.sections.length === 0 ? (
          <p className="arena-empty">All sections are hidden. See Layout.</p>
        ) : null}
        {has('army') ? (
          <div className="arena-section">
            <h3>{army.temper}</h3>
            {(
              [
                ['Trust', army.trust],
                ['Morale', army.morale],
              ] as const
            ).map(([label, bands]) => (
              <div key={label} className="arena-share">
                <span>{label}</span>
                <span className="arena-share__bar" aria-hidden="true">
                  {bands.map((b) =>
                    b.count === 0 ? null : (
                      <i
                        key={b.label}
                        data-tone={b.tone}
                        style={{ flexGrow: b.count }}
                      />
                    ),
                  )}
                </span>
                <span className="arena-share__legend">
                  {bands
                    .filter((b) => b.count > 0)
                    .map((b) => `${String(b.count)} ${b.label}`)
                    .join(' · ')}
                </span>
              </div>
            ))}
          </div>
        ) : null}
        {has('unit') ? (
          <div className="arena-section">
            {selected === undefined ? (
              <p className="arena-muted">Select a piece to inspect it.</p>
            ) : (
              <UnitCard props={props} piece={selected} />
            )}
          </div>
        ) : null}
        {has('roster') ? (
          <div className="arena-section">
            <h4>Your ranks</h4>
            <ul className="arena-roster">
              {sortRoster(pieces, side).map((piece) => {
                const seen = byId.get(piece.id);
                const tone = bandLevel(seen?.trust ?? '').tone;
                return (
                  <li key={piece.id}>
                    <button
                      type="button"
                      data-tone={tone}
                      aria-pressed={piece.id === props.selectedId}
                      aria-label={`${props.nameOf(piece)}, ${piece.role}, ${seen?.trust ?? ''} trust`}
                      title={`${props.nameOf(piece)} · ${piece.role} · ${seen?.trust ?? ''}`}
                      onClick={() => {
                        props.onSelect(
                          piece.id === props.selectedId ? null : piece.id,
                        );
                      }}
                    >
                      <PieceArt piece={piece} manifest={props.manifest} />
                      <i />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
        {has('fallen') ? (
          <div className="arena-section">
            <h4>Off the field</h4>
            {props.fallen.length === 0 ? (
              <p className="arena-muted">Everyone is still standing.</p>
            ) : (
              <ul className="arena-fallen">
                {props.fallen.map(({ piece, how }) => (
                  <li key={piece.id} data-own={piece.side === side}>
                    {props.nameOf(piece)} <em>{how}</em>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </ArenaWindow>
  );
}
