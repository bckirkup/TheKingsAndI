"""Headless pack renderer.

blender -b --python tools/blender/render_pack.py -- --world classic_staunton --stage e1 --anchor-only
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from rig import render_to, setup_rig  # noqa: E402
from worlds import WORLDS, build_world_piece  # noqa: E402

ROLES = ("King", "Queen", "Rook", "Bishop", "Knight", "Pawn")
SIDES = ("w", "b")
MOODS = ("idle", "smug", "panicked", "defiant", "mutinous")
SIDE_WORD = {"w": "white", "b": "black"}


def parse_args(argv: list[str]) -> argparse.Namespace:
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    parser = argparse.ArgumentParser()
    parser.add_argument("--world", required=True, choices=[*WORLDS, "smoke"])
    parser.add_argument("--stage", choices=("e1", "e2"), default="e1")
    parser.add_argument("--anchor-only", action="store_true")
    parser.add_argument("--out", default="")
    return parser.parse_args(argv)


def jobs(args: argparse.Namespace):
    if args.world == "smoke":
        yield ("King", "w", "idle", "smoke-cube.png")
        return
    roles = ("King",) if args.anchor_only else ROLES
    sides = ("w",) if args.anchor_only else SIDES
    moods = ("idle",) if args.stage == "e1" or args.anchor_only else MOODS
    for role in roles:
        for side in sides:
            for mood in moods:
                if args.stage == "e1":
                    name = f"{SIDE_WORD[side]}-{role.lower()}.png"
                else:
                    name = f"{SIDE_WORD[side]}-{role.lower()}-{mood}.png"
                yield (role, side, mood, name)


def main() -> None:
    args = parse_args(sys.argv)
    out_dir = Path(args.out) if args.out else ROOT / "assets-src" / args.world
    out_dir.mkdir(parents=True, exist_ok=True)
    for role, side, mood, name in jobs(args):
        setup_rig()
        if args.world == "smoke":
            from geom import cube, empty_root, material, parent_loose_to

            mat = material("smoke", (0.82, 0.74, 0.52), 0.4)
            root = empty_root()
            cube("smoke", (0, 0, 0.7), (0.8, 0.8, 1.4), mat)
            parent_loose_to(root)
        else:
            build_world_piece(args.world, role, side, mood)
        target = out_dir / name
        render_to(str(target))
        if not target.is_file():
            raise SystemExit(f"render wrote no file: {target}")
        print(f"rendered {target}")


if __name__ == "__main__":
    main()
