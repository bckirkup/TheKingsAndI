import { useState } from 'react';

import { bootstrapRoster } from './careerBootstrap';
import { MatchScreen } from './MatchScreen';
import { selectPlayerSquad } from './squadCareer';

const SEED = 42;

/** A standalone match in the arena. Nothing is written to the career. */
export function ArenaExhibition({
  onExit,
}: {
  readonly onExit: () => void;
}): JSX.Element {
  const [setup] = useState(() => {
    const { roster, identities } = bootstrapRoster(SEED);
    const selection = selectPlayerSquad({
      roster,
      identities,
      matches: [],
      match: 1,
      careerSeed: SEED,
    });
    return {
      roster: [...selection.roster],
      lineup: selection.fielded.lineup.map((member) => ({
        ...member.state,
        status: 'ACTIVE' as const,
      })),
      identities: [...selection.identities],
      events: selection.events,
    };
  });
  return (
    <MatchScreen
      seed={SEED}
      initialRoster={setup.roster}
      initialLineup={setup.lineup}
      identities={setup.identities}
      rosterPreamble={setup.events}
      opponentArchetype="tyrannical"
      exhibition
      onExit={onExit}
    />
  );
}
