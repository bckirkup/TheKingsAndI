# UI

Presentation components for the playable vertical slice (Milestone 4).

| Area | Role |
|---|---|
| `board/` | chessground wrapper and FEN/dest adapters |
| `overlays/` | Trust aura (shape + hue), morale gauge, betrayal marker, inspect hit-target |
| `panels/` | Verdict, override, divergence, relationship inspector |
| `theme/` | Pack `themeTokens` (`tactical-blueprint`; military JSON under `public/assets/packs/`) |

No game logic — state mutations live in `src/orchestration/`.
Overlays stay `pointer-events: none` except the `.piece-overlay__select` corner
chip so chessground drag-to-move is not blocked (S1 board hit-testing).

## Arena (`arena/`)

The default match view: an isometric board in a per-world diorama, with
dockable chat and status windows and a prompt card. Open `?arena=1` for an
exhibition match that leaves the career untouched. "Classic view" returns to
the flat board.

- `camera.ts`: orthographic projection, picking, and the camera limits.
- `settings.ts`: layout preferences, stored in `localStorage`.
- `model.ts`: chat, status, and prompt view models folded from presentation
  events and `ObservationPiece`.
- `environments.json`: scenery and palette for each theme.
