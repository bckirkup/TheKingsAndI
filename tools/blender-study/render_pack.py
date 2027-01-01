"""Game-sprite pack renderer for the character-study figures.

blender -b --python tools/blender-study/render_pack.py -- --set military --anchor-only
python3 tools/blender-study/render_pack.py --list --set military

Writes `{white|black}-{role}-{mood}.png` into assets-src/<set>/.
`--clips` writes `{white|black}-{role}-{clip}-{ff}.png` into assets-src/<set>-clips/.
Does not replace `pnpm assets:render`, which stays on the frozen prototype.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))

# Locked board camera from render_study.VIEWS["board"]:
# azimuth deg, elevation deg, target z, frame height m, aspect w/h.
BOARD_VIEW = (20, 35, 0.95, 2.7, 0.8)

SETS = (
    "military",
    "medieval",
    "corporate",
    "classic_staunton",
    "classic_purist",
    "regimental_1776",
)
SET_ALIASES = {"victorian": "classic_staunton", "purist": "classic_purist"}
ROLES = ("king", "queen", "rook", "bishop", "knight", "pawn")
SIDES = ("white", "black")
MOODS = ("idle", "smug", "panicked", "defiant", "mutinous")
RAW_HEIGHT = 640


def canonical_set(name: str) -> str:
    mapped = SET_ALIASES.get(name, name)
    if mapped not in SETS:
        raise SystemExit(
            f"unknown set {name}; choose from {', '.join((*SETS, *SET_ALIASES))}"
        )
    return mapped


def study_module(set_id: str, side: str) -> str:
    if set_id == "regimental_1776":
        return "continental" if side == "white" else "hessian"
    if set_id == "classic_staunton":
        return "victorian"
    if set_id == "classic_purist":
        return "purist"
    return set_id


def sprite_name(side: str, role: str, mood: str) -> str:
    return f"{side}-{role}-{mood}.png"


def parse(argv: list[str] | None = None) -> argparse.Namespace:
    if argv is None:
        argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    p = argparse.ArgumentParser()
    p.add_argument("--set", required=True)
    p.add_argument("--side", choices=(*SIDES, "both"), default="both")
    p.add_argument("--role", default="all")
    p.add_argument("--mood", default="all")
    p.add_argument("--anchor-only", action="store_true")
    p.add_argument("--clips", action="store_true")
    p.add_argument("--clip", default="all")
    p.add_argument("--detail", type=int, choices=(1, 2, 3), default=3)
    p.add_argument("--samples", type=int, default=64)
    p.add_argument("--height", type=int, default=RAW_HEIGHT)
    p.add_argument("--out", default="")
    p.add_argument("--list", action="store_true")
    return p.parse_args(argv)


def jobs(args: argparse.Namespace):
    set_id = canonical_set(args.set)
    if args.clips:
        from clip_pose import CLIP_FRAME_COUNT, clip_frame_name, clip_ids_for

        clip_ids = clip_ids_for(set_id)
        sides = SIDES if args.side == "both" else (args.side,)
        roles = ROLES if args.role == "all" else tuple(args.role.split(","))
        clips = clip_ids if args.clip == "all" else tuple(args.clip.split(","))
        for role in roles:
            if role not in ROLES:
                raise SystemExit(f"unknown role {role}; choose from {', '.join(ROLES)}")
        for clip in clips:
            if clip not in clip_ids:
                raise SystemExit(
                    f"unknown clip {clip}; choose from {', '.join(clip_ids)}"
                )
        for side in sides:
            for role in roles:
                for clip in clips:
                    for frame in range(CLIP_FRAME_COUNT):
                        yield (
                            set_id,
                            side,
                            role,
                            "idle",
                            clip,
                            frame,
                            clip_frame_name(side, role, clip, frame),
                        )
        return
    if args.anchor_only:
        yield (
            set_id,
            "white",
            "king",
            "idle",
            None,
            0,
            sprite_name("white", "king", "idle"),
        )
        return
    sides = SIDES if args.side == "both" else (args.side,)
    roles = ROLES if args.role == "all" else tuple(args.role.split(","))
    moods = MOODS if args.mood == "all" else tuple(args.mood.split(","))
    for role in roles:
        if role not in ROLES:
            raise SystemExit(f"unknown role {role}; choose from {', '.join(ROLES)}")
    for mood in moods:
        if mood not in MOODS:
            raise SystemExit(f"unknown mood {mood}; choose from {', '.join(MOODS)}")
    for side in sides:
        for role in roles:
            for mood in moods:
                yield (
                    set_id,
                    side,
                    role,
                    mood,
                    None,
                    0,
                    sprite_name(side, role, mood),
                )


def out_dir(args: argparse.Namespace, set_id: str) -> Path:
    if args.out:
        return Path(args.out)
    if args.clips:
        return ROOT / "assets-src" / f"{set_id}-clips"
    return ROOT / "assets-src" / set_id


def main() -> None:
    args = parse()
    planned = list(jobs(args))
    if args.list:
        for *_rest, name in planned:
            print(name)
        return
    render_jobs(args, planned)


def render_jobs(args: argparse.Namespace, planned) -> None:
    import importlib
    import math

    import bpy
    from mathutils import Vector

    from materials import Palette
    from meshkit import Builder
    from clip_pose import install_clip
    from clip_pose import apply_purist_clip
    from pack_pose import apply_purist_mood, fit_pack_figure, install, install_side_palette
    from render_study import VIEWS, add_light, setup_render

    if VIEWS["board"] != BOARD_VIEW:
        raise SystemExit("study board view drifted from the locked pack camera")

    dest = out_dir(args, planned[0][0])
    dest.mkdir(parents=True, exist_ok=True)
    az0, el0, tz, fh, aspect = BOARD_VIEW

    for set_id, side, role, mood, clip, frame, name in planned:
        install(mood, side, set_id)
        install_clip(clip, frame, role)
        install_side_palette(set_id, side)
        scene = setup_render(args.samples)
        module = importlib.import_module(study_module(set_id, side))
        pal = Palette(args.detail)
        module.CAST[role](Builder(args.detail), pal, mood)
        from clip_pose import apply_mount_clip

        apply_mount_clip()
        if set_id == "classic_purist":
            if clip is None:
                apply_purist_mood(mood)
            else:
                apply_purist_clip()
        fit_pack_figure(set_id, side, role)

        rig = bpy.data.objects.new("LightRig", None)
        scene.collection.objects.link(rig)
        add_light(rig, "Key", (-2.2, -2.6, 3.2), 420, 1.6, (1.0, 0.92, 0.82))
        add_light(rig, "Fill", (2.6, -2.2, 1.4), 110, 2.5, (0.82, 0.88, 1.0))
        add_light(rig, "Rim", (1.6, 2.6, 2.8), 380, 1.0, (1.0, 0.85, 0.7))
        add_light(rig, "Rim2", (-2.0, 2.2, 1.8), 200, 1.0, (0.75, 0.85, 1.0))

        cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
        scene.collection.objects.link(cam)
        scene.camera = cam
        cam.data.lens = 85
        cam.data.sensor_fit = "VERTICAL"
        cam.data.sensor_height = 36

        az = math.radians(az0)
        el = math.radians(el0)
        dist = fh / 2 / (18 / 85)
        target = Vector((0, 0, tz))
        cam.location = target + dist * Vector(
            (math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))
        )
        cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
        rig.rotation_euler = (0, 0, az)
        scene.render.resolution_y = args.height
        scene.render.resolution_x = int(args.height * aspect)
        path = dest / name
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)
        if not path.is_file():
            raise SystemExit(f"render wrote no file: {path}")
        print(f"rendered {path}")


if __name__ == "__main__":
    main()
