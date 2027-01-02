# App

React shell, routing, and campaign screens. Composition root: may construct
engine ports and wire orchestration into UI.

## Landed

- Career bootstrap and campaign hub
- Match screen, roster, and debrief surfaces
- Theme provider and onboarding track shells
- First-run opening sequence, appointment scene, help, save, and exit

## Important footgun

The interactive match path constructs a real engine port: the vendored
`lozza.cjs` runs as a classic Web Worker behind the same `UciEngine` adapter
as the harness (`src/engine/workerLozza.ts`; `src/engine/README.md` documents
the node/bundle split). Its `determinismId` names the same vendored artifact
and policy tokens as the Node Lozza port, so a browser journal is comparable
to a harness journal. The headless harness selects among all four ports via
`sim/`: `--engine=lozza` (default), `stockfish`, `caissa` (opt-in via
`CAISSA_ENGINE_PATH`), or `fake`. Browser matches search at the psychology
layer's per-piece `D_i` depths; the harness-only `--depth-cap` tractability
wrapper is not part of the app path.

## Session shell

First launch plays the opening film (`/assets/intro/opening.webm` or
`.mp4`): the pieces dress the board, take their places, and wait on the
empty commander seat, then the appointment scene. If the film is missing,
the intro falls back to the stills-and-captions sequence in
`src/narrative/packs/military/introSequence.json`. Skip on the gathering
continues to the appointment. Replay lives on the campaign hub and in Help
(`?` or F1). The synthesized score is an original arrangement that remixes
public-domain Bach and Joplin fragments from pitches, never from a
commercial recording. Playback starts muted until Play or Unmute. See
`public/assets/intro/README.md`.

The career auto-saves to IndexedDB. During a match, a settled ply is
checkpointed so Leave in the session bar → Save and leave, or a later
Resume match, restores the same session and the arena chat from that
position. An order still being judged is not saved (ADR 0034).

See `docs/playtest/milestone-4-vertical-slice.md` for the playable-slice note.
