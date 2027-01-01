import { useMemo, useState } from 'react';

import type {
  MatchSession,
  MatchSessionSnapshot,
} from '../orchestration/matchSession';
import type { ObservationPiece } from '../orchestration/observation';
import type { PieceIdentityRecord } from '../persistence';
import { ArenaView } from '../ui/arena/ArenaView';
import type { ChatLine } from '../ui/arena/model';
import type {
  StudioBoardState,
  ThemeManifest,
  ThemeSetId,
} from '../ui/themeSlice/contract';
import { DEFAULT_WORLD_ID } from '../narrative/packLoader';
import {
  arenaDecision,
  arenaNotice,
  arenaOrders,
  checkedKing,
  cueFollowsMove,
  cueTone,
  withPendingMood,
} from './arenaMatch';
import {
  presentationFromMatch,
  terminalPresentation,
  type MatchStudioSeed,
} from './liveMatchStudio';

export interface LiveArenaProps {
  readonly snapshot: MatchSessionSnapshot;
  readonly session: MatchSession;
  readonly refresh: () => void;
  readonly studio: StudioBoardState;
  readonly seed: MatchStudioSeed;
  readonly roster: readonly ObservationPiece[];
  readonly identities: readonly PieceIdentityRecord[];
  readonly dialogue: string | null;
  readonly phase: string;
  readonly subtitle: string;
  readonly interactive: boolean;
  readonly themeId: ThemeSetId;
  readonly worldId?: string;
  readonly opener?: string;
  readonly manifestError?: string | null;
  readonly themeChoices?: readonly ThemeSetId[];
  readonly manifest: ThemeManifest | null;
  readonly onTheme: (id: ThemeSetId) => void;
  readonly reducedMotion: boolean;
  readonly onClassic: () => void;
  readonly onExit?: () => void;
  readonly local: readonly ChatLine[];
  readonly onLocal: (lines: readonly ChatLine[]) => void;
}

export function LiveArena(props: LiveArenaProps): JSX.Element {
  const { snapshot, session, refresh, seed, identities } = props;
  const { board, playerSide, pending, dialogueCue } = snapshot;
  const [busy, setBusy] = useState(false);
  const [inFlight, setInFlight] = useState<readonly [string, string] | null>(
    null,
  );

  const names = useMemo(
    () => new Map(identities.map((i) => [i.id, i.name])),
    [identities],
  );
  const events = useMemo(() => {
    const projected = presentationFromMatch(
      snapshot.events,
      seed,
      playerSide,
      dialogueCue,
    );
    return [
      ...projected,
      ...terminalPresentation({
        phase: snapshot.phase,
        winScore: snapshot.winScore,
        dismissed: snapshot.dismissed,
        pieces: props.studio.pieces,
        playerSide,
      }),
    ];
  }, [
    snapshot.events,
    snapshot.phase,
    snapshot.winScore,
    snapshot.dismissed,
    seed,
    playerSide,
    dialogueCue,
    props.studio.pieces,
  ]);
  const fen = board.fen();
  const canOrder = props.interactive && !busy;
  const orders = useMemo(
    () => (canOrder ? arenaOrders(board) : []),
    [canOrder, board, fen],
  );

  const run = (work: () => Promise<unknown>): void => {
    setBusy(true);
    const done = work();
    refresh();
    void done.finally(() => {
      setBusy(false);
      setInFlight(null);
      refresh();
    });
  };
  const nameOf = (id: string, role: string): string => names.get(id) ?? role;
  const check = checkedKing(board);
  const worldId = props.worldId ?? DEFAULT_WORLD_ID;
  const spoken =
    dialogueCue === null || props.dialogue === null
      ? null
      : {
          key: `${dialogueCue.eventKind}:${dialogueCue.pieceId}:${dialogueCue.san}:${props.dialogue}`,
          pieceId: dialogueCue.pieceId,
          text: props.dialogue,
          tone: cueTone(dialogueCue.eventKind),
          san: cueFollowsMove(dialogueCue.eventKind) ? dialogueCue.san : null,
        };

  return (
    <ArenaView
      subtitle={props.subtitle}
      phase={props.phase}
      ply={snapshot.ply}
      busy={busy}
      side={playerSide}
      pieces={withPendingMood(props.studio.pieces, pending)}
      events={events}
      roster={props.roster}
      names={names}
      themeId={props.themeId}
      manifest={props.manifest}
      onTheme={props.onTheme}
      orders={orders}
      onOrder={(order) => {
        const found = orders.find(
          (o) =>
            o.from === order.from && o.to === order.to && o.san === order.san,
        );
        if (found === undefined) return;
        setInFlight([found.from, found.to]);
        run(() => session.submitPlayerIntent(found.intent));
      }}
      lastMove={snapshot.lastMove}
      pendingMove={
        pending === null ? inFlight : [pending.intent.from, pending.intent.to]
      }
      checkSquare={check}
      {...(props.themeChoices === undefined
        ? {}
        : { themeChoices: props.themeChoices })}
      decision={arenaDecision(
        snapshot,
        nameOf,
        props.dialogue,
        {
          override: () => {
            run(() => session.confirmOverride());
          },
          replan: () => {
            session.replanAfterRefusal();
            refresh();
          },
          acknowledge: () => {
            run(() => session.acknowledgeDesertion());
          },
          step: () => {
            run(() => session.stepSuccession());
          },
          fastForward: () => {
            run(() => session.fastForwardSuccession());
          },
          ...(props.onExit === undefined ? {} : { exit: props.onExit }),
        },
        worldId,
      )}
      notice={
        busy
          ? null
          : (props.manifestError ?? null) !== null
            ? {
                id: 'theme-manifest',
                tone: 'bad',
                kicker: 'World art',
                title: 'Theme pack failed to load',
                body: props.manifestError ?? '',
                quote: null,
                pieceId: null,
                facts: [],
                optional: false,
                actions: [],
              }
            : arenaNotice(
                snapshot,
                props.roster,
                nameOf,
                props.dialogue,
                check !== null && canOrder,
                worldId,
                props.opener,
              )
      }
      spoken={spoken}
      reducedMotion={props.reducedMotion}
      onClassic={props.onClassic}
      local={props.local}
      onLocal={props.onLocal}
      {...(props.onExit === undefined ? {} : { onExit: props.onExit })}
    />
  );
}
