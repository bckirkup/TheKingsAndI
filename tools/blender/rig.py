"""Locked camera, lights, and transparent film for every piece render."""

from __future__ import annotations

import math

import bpy

from geom import reset_scene

RENDER_WIDTH = 512
RENDER_HEIGHT = 640


def setup_rig() -> None:
    reset_scene()
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = RENDER_WIDTH
    scene.render.resolution_y = RENDER_HEIGHT
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.filepath = ""

    eevee = getattr(scene, "eevee", None)
    if eevee is not None and hasattr(eevee, "taa_render_samples"):
        eevee.taa_render_samples = 32

    target = bpy.data.objects.new("PieceTarget", None)
    scene.collection.objects.link(target)
    target.location = (0.0, 0.0, 1.15)

    cam_data = bpy.data.cameras.new("PieceCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 4.6
    camera = bpy.data.objects.new("PieceCam", cam_data)
    scene.collection.objects.link(camera)
    camera.location = (0.35, -5.6, 3.05)
    track = camera.constraints.new(type="TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"
    scene.camera = camera

    _sun("Key", energy=3.4, rot=(math.radians(48), math.radians(-18), math.radians(28)))
    _sun("Fill", energy=1.1, rot=(math.radians(70), math.radians(20), math.radians(-40)))
    _sun("Rim", energy=1.6, rot=(math.radians(20), math.radians(160), math.radians(10)))

    world = bpy.data.worlds.new("PieceWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg is not None:
        bg.inputs[0].default_value = (0.02, 0.02, 0.02, 1.0)
        bg.inputs[1].default_value = 0.15


def _sun(name: str, energy: float, rot) -> None:
    data = bpy.data.lights.new(name, type="SUN")
    data.energy = energy
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.rotation_euler = rot


def render_to(path: str) -> None:
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
