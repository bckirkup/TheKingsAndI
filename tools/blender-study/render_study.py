"""Render the character study for any of the piece sets.

blender -b --python tools/blender-study/render_study.py -- --detail 3 --views hero,head,back --moods all
blender -b --python tools/blender-study/render_study.py -- --side continental --pieces all --views lineup,head
"""

from __future__ import annotations

import argparse
import importlib
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))

from materials import Palette  # noqa: E402
from meshkit import Builder  # noqa: E402
from moods import MOODS  # noqa: E402

# name: (azimuth deg, elevation deg, target z, frame height m, aspect w/h)
# "head", "face" and "bust" measure target z from the eyes; azimuth None looks straight at the face.
VIEWS = {
    "hero": (28, 8, 0.98, 2.6, 0.75),
    "lineup": (28, 8, 1.08, 2.95, 0.85),
    "front": (0, 5, 0.98, 2.6, 0.75),
    "side": (90, 5, 0.98, 2.6, 0.75),
    "back": (150, 8, 0.98, 2.6, 0.75),
    "head": (30, 6, 0.09, 0.64, 0.8),
    "face": (None, 4, -0.03, 0.26, 1.0),
    "bust": (24, 6, -0.04, 0.72, 0.9),
    "board": (20, 35, 0.95, 2.7, 0.8),
}


SIDES = ("hessian", "continental", "military", "medieval", "corporate", "victorian", "purist")


def cast(side):
    return importlib.import_module(side).CAST


def parse():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--detail", type=int, choices=(1, 2, 3), default=3)
    p.add_argument("--views", default="hero,head,back")
    p.add_argument("--moods", default="idle", help="comma-separated moods, or 'all'")
    p.add_argument("--side", choices=SIDES, default="hessian")
    p.add_argument("--pieces", default="bishop", help="comma-separated pieces, or 'all'")
    p.add_argument("--height", type=int, default=1400)
    p.add_argument("--samples", type=int, default=96)
    p.add_argument("--out", default=str(ROOT / "assets-src" / "study" / "hessian-bishop"))
    p.add_argument("--save-blend", action="store_true")
    return p.parse_args(argv)


def setup_render(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "METAL", "HIP"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
        except TypeError:
            continue
        gpus = [dv for dv in prefs.devices if dv.type == kind]
        if gpus:
            for dv in prefs.devices:
                dv.use = dv.type == kind
            scene.cycles.device = "GPU"
            break
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except TypeError:
        pass

    world = bpy.data.worlds.new("Studio")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes.get("Background")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.05, 0.04, 0.035, 1)
    ramp.color_ramp.elements[1].position = 0.8
    ramp.color_ramp.elements[1].color = (0.55, 0.58, 0.65, 1)
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.8
    return scene


def add_light(rig, name, loc, energy, size, color):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.size, data.color = energy, size, color
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = rig
    obj.location = loc
    obj.rotation_euler = (Vector((0, 0, 1.1)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def main():
    args = parse()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    moods = list(MOODS) if args.moods == "all" else args.moods.split(",")
    for mood in moods:
        if mood not in MOODS:
            raise SystemExit(f"unknown mood {mood}; choose from {', '.join(MOODS)}")
    CAST = cast(args.side)
    pieces = list(CAST) if args.pieces == "all" else args.pieces.split(",")
    for piece in pieces:
        if piece not in CAST:
            raise SystemExit(f"unknown piece {piece}; choose from {', '.join(CAST)}")
    for piece in pieces:
        for mood in moods:
            render_mood(args, out, piece, mood)


def render_mood(args, out, piece, mood):
    scene = setup_render(args.samples)
    cast(args.side)[piece](Builder(args.detail), Palette(args.detail), mood)
    stem = mood if piece == "bishop" else f"{piece}-{mood}"
    if args.side != "hessian":
        stem = f"{args.side}-{piece}-{mood}"
    pivot = bpy.data.objects.get("HeadPivot")
    head = pivot.matrix_world.copy() if pivot else Matrix.Translation((0, 0, 1.2))
    look = head.to_3x3() @ Vector((0, -1, 0))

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

    for view in args.views.split(","):
        az, el, tz, fh, aspect = VIEWS[view]
        el = math.radians(el)
        if az is None:
            az = math.atan2(look.x, -look.y) + math.radians(8)
            el += math.asin(look.normalized().z)
        else:
            az = math.radians(az)
        dist = fh / 2 / (18 / 85)
        target = Vector((0, 0, tz))
        if view in ("head", "face", "bust"):
            target = head.translation + target
        cam.location = target + dist * Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
        cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
        rig.rotation_euler = (0, 0, az)
        scene.render.resolution_y = args.height
        scene.render.resolution_x = int(args.height * aspect)
        path = out / f"d{args.detail}-{stem}-{view}.png"
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)
        print(f"rendered {path}")

    if args.save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(out / f"{args.side}-{piece}-d{args.detail}-{mood}.blend"))


if __name__ == "__main__":
    main()
