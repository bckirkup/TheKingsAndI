---
name: browser-e2e-testing
description: Drive The Kings and I through a full match in a real browser — fresh career bootstrap, ordering moves on the chessground board, forcing refusals, reaching a terminal state, and rendering the match audit. Use ONLY when the PR's principal subject is a user-facing UI feature (screens, overlays, board interactions, rendered state); logic, orchestration, persistence, and sim changes verify at the shell level (vitest + `pnpm sim`) without a browser — see typescript-toolchain.
---

# Browser end-to-end testing (The Kings and I)

## Bring the app up

`node`/`pnpm` are not on PATH in a fresh shell — export first:

```bash
export PATH="$HOME/.nvm/versions/node/v24.19.0/bin:$PATH"
pnpm install
pnpm dev            # Vite on http://localhost:5173 (localhost only —
                    # 127.0.0.1:5173 is refused unless you pass --host)
```

If `pnpm dev` silently exits (code 0) in a one-shot exec shell, the shell's
stdin EOF is killing the process — start Vite directly in a **persistent**
shell (`shell_id`) instead: `node node_modules/vite/bin/vite.js`. It stays
alive in the background.

## Real-engine pacing (Lozza worker)

Since the match UI runs vendored Lozza in a Web Worker
(`createLozzaWorkerPort`), expect real search latency: ~8–15 s per player ply
(mover-insight + audit searches), and "Fast-forward to end" takes ~1 min for
~75 succession plies — the screen does not repaint mid-loop, so do not mistake
the frozen board for a hang. DevTools → Sources shows **two** named
`lozza-engine` workers (the port's shared + best engines); the worker script
fetch (`/vendor/lozza/lozza.cjs`, ~653 KB) appears in
`performance.getEntriesByType('resource')` with `initiatorType: 'other'`.
Verify the swap via the downloaded journal's `determinismId`
(`lozza-11/artifact-...`, not `ui-fake/...`) or the audit's board-quality line —
real evals are negative on deliberately bad king walks.

## Reset to a fresh career

Career state lives in an IndexedDB database named `living-chess`. To force a
fresh 31-member bootstrap (seed 42, names Aethelgard…Petra; 1 King, 2 Queens,
4 Rooks, 4 Bishops, 4 Knights, 16 Pawns — 16 of them are fielded on the board),
run this in the browser console and reload — `await` at top level fails over
CDP, so use a promise chain:

```js
indexedDB.databases().then(dbs => {
  dbs.forEach(d => indexedDB.deleteDatabase(d.name));
  console.log('deleted ' + dbs.map(d => d.name).join(','));
});
```

## Screen path

Campaign hub → "Begin first match" → Roster screen (click a row to see its
service record + bench/fire consequence preview) → "Confirm lineup (31 active)"
→ Match screen → terminal state → "Fast-forward to end" (succession) → Match
audit → "Continue" → Campaign hub.

## Ordering a move on the board

Chessground needs a real press-move-release: `mouse_move` to the origin square,
`left_mouse_down` (no coordinate argument — it is rejected), several
intermediate `mouse_move` steps, then `left_mouse_up` on the destination —
**also with no coordinate argument** (it is rejected and the drag stays live,
ghost piece on the cursor, until a bare `left_mouse_up` lands it). A drop on an
illegal square cancels silently: no order, no journal/telemetry entry — if a
drag "does nothing", screenshot after `left_mouse_down` and check the green
dots to confirm the destination is actually legal (e.g. a self-blocked
diagonal).
After `left_mouse_down`, take a screenshot: chessground draws green dots on the
legal destinations, which is the reliable way to calibrate square centres
(rank/file centres are easy to get off by one square). Read
`document.querySelector('cg-board').getBoundingClientRect()` and scale it by
1024/1600 to convert board geometry into computer-tool coordinates rather than
eyeballing the squares.

Board hit-testing (S1 / S2a): overlay shells use `pointer-events: none`; only
`.piece-overlay__select` (corner chip) is `pointer-events: auto`, so chessground
receives drag-to-move on the square centre. If a drag still fails, confirm
`elementFromPoint` is not a full-square overlay before blaming the board.

## Reaching a terminal state quickly

Dismissal fires when mean roster trust ≤ `DISMISSAL_MEAN_TRUST` (-25). Each
forced override costs -35 trust to the piece and -8 to every witness, so roughly
6 overrides ends the match. Order obviously bad moves (queen sorties such as
Qh5/Qxh7, `Bc4`/`Bxf7`, king walks) — they get refused, then scroll the right
aside panel down and click "Force <san>". Terminal banner reads
"Dismissed — the King commands the remainder"; the succession panel then offers
"Step King's move" / "Fast-forward to end".

## ADR 0018 (no arithmetic shown to the player)

Board overlays are clean: `aria-label="<Name>, <Role>, <band> trust, <band>
morale"` and `title="Morale is strong"`. The surfaces that still print raw
numbers are the refusal dialog (`src/ui/panels/VerdictPanels.tsx` — piece view /
commander implied / faith gap / perceived value / refusal threshold, plus
"Trust to piece: -35" and "Witness trust: -8 each") and the "Quiet compliance"
panel ("Trust is -4"). Check these explicitly when auditing qualitative-label
work.

## Arena view

Matches now open in the isometric arena. `http://localhost:5173/?arena=1`
starts an exhibition match directly. To use the chessground steps above,
click "Classic view" first. In the arena, click a piece
(`.arena-piece__hit[data-square]`) and then a lit square
(`.arena-tile--legal[data-square]` or `.arena-tile--capture`), or type an
order such as `e2e4` into the chat box. `.arena-score[data-busy="true"]`
marks a move in progress. `e2e4` then `d1h5` in the exhibition draws a refusal.

## Devin Secrets Needed

None — the app is fully local and offline (no runtime LLM, no API key).
