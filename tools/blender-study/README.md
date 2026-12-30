# Blender character study

Procedural Blender models for a more realistic Regimental 1776 set. These
scripts are a study and are separate from the frozen prototype in
`tools/blender/`. They do not feed the shipped sprite packs.

![Both sides of Regimental 1776](previews/both-sides.jpg)

## Hessian side

![Hessian cast](previews/hessian-cast.jpg)

## Continental side

![Continental cast](previews/continental-cast.jpg)

## Moods

The Hessian grenadier has all five moods. The two pawns reuse his poses. The
other pieces have only an idle pose so far.

![Grenadier moods](previews/grenadier-moods.jpg)

## Rendering

Requires Blender 5.3. Output goes to `assets-src/study/` unless `--out` is set.

```bash
blender -b --python tools/blender-study/render_study.py -- --side continental --pieces all --views lineup,head --out assets-src/study/continental-cast
blender -b --python tools/blender-study/render_study.py -- --moods all --views lineup,face
```

Add `--save-blend` to keep the generated `.blend` scene.

## Layout

- `render_study.py`: command line, camera, and lighting.
- `hessian.py`, `continental.py`: the cast for each side.
- `grenadier.py`: the grenadier and the shared body, arms, and equipment.
- `head.py`: sculpted head, expressions, hair, and mitre cap.
- `moods.py`: facial expression and pose for each mood.
- `kit.py`: hats, boots, weapons, and other shared parts.
- `horse.py`: the cavalry horse.
- `meshkit.py`, `materials.py`: mesh helpers and materials.
