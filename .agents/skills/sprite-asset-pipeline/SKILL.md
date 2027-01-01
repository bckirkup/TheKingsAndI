---
name: sprite-asset-pipeline
description: Produce piece sprites for The Kings and I from the in-repo Blender scenes, then post-process with `pnpm assets --skip-cutout` and the contact-sheet QC loop. Use whenever creating, restyling, or auditing game art assets.
---

# Sprite asset pipeline

Goal: Blender renders land in `public/assets/packs/<pack>/` as transparent,
tile-sized PNGs the renderer can consume.

Commercial sprite generators are out of scope. Consistency comes from one
locked camera and lighting rig in `tools/blender/rig.py`.

## The loop

1. **Style anchor first.** Render the white king idle for a world
   (`pnpm assets:render -- --world <world> --stage e1 --anchor-only`) and get
   the owner to approve that contact sheet before the rest of the set.
   Process the anchor with `--preview` so the shipped pack is left intact:
   `pnpm assets -- --set <world> --skip-cutout --preview`.
2. **Stage raws** in `assets-src/<world>/` (gitignored). Filename becomes the
   sprite name (normalized to kebab-case).
3. **Process:** `pnpm assets -- --set <world> --skip-cutout`.
   A shipped pack is replaced only when the staged build contains every
   image the world's theme manifest names for both sides.
   Each raw → alpha-trim → fit into the tile box →
   `public/assets/packs/<world>/<name>.png`, plus `manifest.json` and
   `contact-sheet.png`.
4. **Self-QC:** open `contact-sheet.png` and look at it — clipped feet, weak
   silhouettes, side mix-ups. `alphaMean` near 0 means the frame is still opaque.
5. **Human QC:** commit the pack; the contact sheet is the review surface.
6. `--check` mode (`pnpm assets -- --set <world> --check`) re-verifies the pack
   on disk against the manifest.

## Options

- `--input <dir>` — stage raws somewhere other than `assets-src/<world>/`.
- `--preview` — write the processed pack under `assets-src/<world>-preview/`
  instead of `public/assets/packs/<world>/`.
- `--out <dir>` — write the processed pack to an explicit directory.
- `--size <WxH>` — tile box (default 256x320, pieces are taller than wide).
- `--skip-cutout` — required for Blender frames, which already have alpha.

## Toolchain

- Blender 5.3 prototype (frozen): `pnpm assets:render -- --world <world> --stage e1|e2`
- Study pack renderer: `blender -b --python tools/blender-study/render_pack.py -- --set <set>`
- Arena clips: `blender -b --python tools/blender-study/render_pack.py -- --set <set> --clips` then `pnpm assets -- --set <set> --input assets-src/<set>-clips --skip-cutout --preview --size 256x320 --out assets-src/<set>-clips-preview`. Clip frames share one crop so a drop, slide, or stride stays visible after the tile fit. Classic Purist uses `place`, `slide`, and `tip` in place of `walk` and capture.
- ImageMagick 7 `magick` on PATH. On Windows, do not use `convert.exe`.
- rembg is only needed for opaque source images.

## Conventions

- Packs live under `public/assets/packs/<world>/`.
- Theme mood `asset` paths point at those processed PNGs.
- Raws are NOT committed (gitignored `assets-src/`).
- Worlds: `classic_staunton`, `classic_purist`, `regimental_1776`, `military`,
  `medieval`, `corporate`.
