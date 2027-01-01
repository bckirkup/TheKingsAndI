# Blender character study

Procedural Blender models for more realistic versions of the six piece sets.
These scripts are a study and are separate from the frozen prototype in
`tools/blender/`. Game sprites come from `render_pack.py`; `pnpm assets:render`
stays on the prototype.

## Regimental 1776

![Both sides of Regimental 1776](previews/both-sides.jpg)

### Hessian side

![Hessian cast](previews/hessian-cast.jpg)

### Continental side

![Continental cast](previews/continental-cast.jpg)

## Military

A generic WWII-era army. Bases are battlefield earth on a brass shell rim.

![Military cast](previews/military-cast.jpg)

## Medieval

The mid-1300s. Bases are castle masonry.

![Medieval cast](previews/medieval-cast.jpg)

## Corporate

Bases are stacks of gold coins.

![Corporate cast](previews/corporate-cast.jpg)

## Classic Staunton

A Victorian chess club around 1850. Bases are stacks of gaming chips.

![Classic Staunton cast](previews/victorian-cast.jpg)

## Classic Purist

Turned boxwood Staunton pieces on felt pads.

![Classic Purist pieces](previews/purist-cast.jpg)

## Moods

The Hessian grenadier has all five moods. The two Regimental 1776 pawns reuse
his poses. The other pieces have only an idle pose so far, and the five newer
sets have only one side.

![Grenadier moods](previews/grenadier-moods.jpg)

## Rendering

Requires Blender 5.3. Output goes to `assets-src/study/` unless `--out` is set.

```bash
blender -b --python tools/blender-study/render_study.py -- --side continental --pieces all --views lineup,head --out assets-src/study/continental-cast
blender -b --python tools/blender-study/render_study.py -- --moods all --views lineup,face
blender -b --python tools/blender-study/render_pack.py -- --set military --anchor-only
python3 tools/blender-study/render_pack.py --list --set victorian
pnpm assets -- --set military --skip-cutout --preview --size 256x320
blender -b --python tools/blender-study/render_pack.py -- --set military --clips
pnpm assets -- --set military --input assets-src/military-clips --skip-cutout --preview --size 256x320 --out assets-src/military-clips-preview
```

The pack renderer uses the locked study `board` camera and writes
`{white|black}-{role}-{mood}.png` into gitignored `assets-src/<set>/`.
`--clips` writes `{white|black}-{role}-{clip}-{ff}.png` into
`assets-src/<set>-clips/`. Classic Purist uses `place`, `slide`, and `tip`
instead of `walk`, `capture_victor`, and `capture_victim`.
`--set victorian` maps to `classic_staunton`.

`--side` accepts `hessian`, `continental`, `military`, `medieval`,
`corporate`, `victorian` (Classic Staunton), and `purist`. Add `--save-blend`
to keep the generated `.blend` scene.

## Layout

- `render_study.py`: command line, camera, and lighting.
- `render_pack.py`: locked board-camera pack renderer for game filenames.
- `pack_pose.py`: mood overlay (face and body from `moods.py`; authored arms stay on the role's props) and black-side palettes for pack renders.
- `clip_pose.py`: arena clip body overlays on the authored idle pose.
- `hessian.py`, `continental.py`: the cast for each Regimental 1776 side.
- `military.py`, `medieval.py`, `corporate.py`, `victorian.py`, `purist.py`:
  the casts for the other sets.
- `wardrobe.py`: shared poses, clothing, headgear, and props.
- `bases.py`: a base suited to each set.
- `grenadier.py`: the grenadier and the shared body, arms, and equipment.
- `head.py`: sculpted head, expressions, hair, and mitre cap.
- `moods.py`: facial expression and pose for each mood.
- `kit.py`: hats, boots, weapons, and other shared parts.
- `horse.py`: the cavalry horse.
- `meshkit.py`, `materials.py`: mesh helpers and materials.
