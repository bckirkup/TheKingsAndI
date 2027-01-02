# Introductory film and score

The product intro surface looks for a real film at:

- `/assets/intro/opening.webm`
- `/assets/intro/opening.mp4`

Captions: `/assets/intro/opening.vtt`

Poster still (already in tree): `/assets/packs/military/white-king-idle.png`

The committed film is a 28-second title-card gathering assembled from the
military pack stills and the synthesized score. Rebuild with:

```bash
node scripts/generate-intro-audio.mjs
node scripts/generate-intro-film.mjs
```

`generate-intro-film.mjs` calls ImageMagick and FFmpeg as offline tools.
Neither is a runtime dependency of the app.

## Score: original arrangement, public-domain compositions

No commercial recording, YouTube rip, or live-copyright performance is
shipped. A public-domain *composition* is not a public-domain *recording*.
Every pitched voice in these files was synthesized from published pitches
by `scripts/generate-intro-audio.mjs` (Node built-ins only: no samples, no
soundfont, no third-party runtime).

Committed cues (mono 16-bit WAV, 11.025 kHz, so each file stays under the
repository's 512 KB added-file limit):

- `/assets/intro/gathering.wav` — quiet pre-show while the pieces take their
  places and wait to meet the players (~18 s)
- `/assets/intro/theme.wav` — the appointment theme after the gathering (~10 s)

Regenerate with:

```bash
node scripts/generate-intro-audio.mjs
```

The WAV files are project assets under the same dual license as the rest of
the repository. The generator is an offline tool and is not a runtime
dependency of the app.

### Provenance

| Work | Composer | Publication / composition | What we use | How it is produced | License |
|---|---|---|---|---|---|
| Original hall drone, tuning plucks, and D-Dorian motif “The Empty Seat” | This project | 2027 | Gathering texture and appointment theme | Synthesized sines + filtered noise, Node LCG seed 42 / 7 | Project dual license (AGPL-3.0 + commercial) |
| Prelude from Cello Suite No. 1 in G major, BWV 1007 | Johann Sebastian Bach | Composed c. 1717–1723; first published 1824 (Paris) | Opening broken-chord cell, slowed, fragmented, then transposed toward D as the pieces settle | Synthesized from equal-temperament pitches; no recording loaded | Composition public domain (published before 1931). Our synthesis is an original project recording |
| “The Entertainer” | Scott Joplin | Published 1902 | Short chromatic pickup (D–D♯–E–C), quiet and off to one side as a private tune-up | Synthesized from equal-temperament pitches; no recording loaded | Composition public domain (published 1902). Our synthesis is an original project recording |

No soundfont or sample library is used. If a later film mix adds a
soundfont, document that font’s license before shipping it.

### Intended mapping

1. Quiet hall, D drone — the commander’s seat is empty.
2. Scattered pitches and broken Bach fragments — the line and the officers
   find their squares.
3. A short Joplin pickup — private preparations, not a concert.
4. The gathering holds on D — both armies wait to meet the players.
5. Original D–A–G–F–E–D motif, then a short Bach cadence and an open fifth
   — the appointment begins.

Playback starts muted until Play or Unmute. Skip stops the cue. Do not
replace these files with copyrighted game scores or with modern commercial
performances of public-domain works.

If the film files are absent, the intro plays the authored
gathering-and-captions sequence in
`src/narrative/packs/military/introSequence.json`.

Do not add unlicensed or GPL-only media.
