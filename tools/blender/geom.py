"""Shared mesh helpers for piece scenes. Blender 5.x, headless-safe."""

from __future__ import annotations

import math
from typing import Iterable

import bpy
from mathutils import Euler, Vector


def reset_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            block.remove(item)


def material(name: str, color: tuple[float, float, float], roughness: float = 0.42, metallic: float = 0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is None:
        raise RuntimeError("Principled BSDF missing")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    if "Metallic" in bsdf.inputs:
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def _link(obj, mat) -> None:
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)
    obj.select_set(False)


def cube(name: str, loc, scale, mat, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    _link(obj, mat)
    return obj


def sphere(name: str, loc, radius: float, mat, segments: int = 24):
    bpy.ops.mesh.primitive_uv_sphere_add(
        radius=radius, location=loc, segments=segments, ring_count=max(12, segments // 2)
    )
    obj = bpy.context.active_object
    obj.name = name
    _link(obj, mat)
    return obj


def cylinder(name: str, loc, radius: float, depth: float, mat, rot=(0.0, 0.0, 0.0), verts: int = 24):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot
    )
    obj = bpy.context.active_object
    obj.name = name
    _link(obj, mat)
    return obj


def cone(name: str, loc, radius1: float, depth: float, mat, rot=(0.0, 0.0, 0.0), radius2: float = 0.0):
    bpy.ops.mesh.primitive_cone_add(
        vertices=24,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    _link(obj, mat)
    return obj


def torus(name: str, loc, major: float, minor: float, mat, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_torus_add(
        location=loc,
        rotation=rot,
        major_radius=major,
        minor_radius=minor,
        major_segments=24,
        minor_segments=12,
    )
    obj = bpy.context.active_object
    obj.name = name
    _link(obj, mat)
    return obj


def empty_root(name: str = "PieceRoot"):
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    return root


def parent_loose_to(root) -> None:
    """Parent piece meshes only. The camera target must stay unscaled."""
    for obj in list(bpy.context.scene.objects):
        if obj.type != "MESH" or obj.parent is not None:
            continue
        obj.parent = root


def apply_mood(root, mood: str, figurative: bool) -> None:
    """Pose the whole figure. Camera and lights stay locked."""
    tilt = {
        "idle": (0.0, 0.0, 0.0),
        "smug": (math.radians(-10), 0.0, math.radians(16 if figurative else 12)),
        "panicked": (math.radians(18), 0.0, math.radians(-14)),
        "defiant": (math.radians(-16), 0.0, math.radians(-8)),
        "mutinous": (math.radians(6), 0.0, math.radians(28 if figurative else 22)),
    }.get(mood, (0.0, 0.0, 0.0))
    lift = {
        "idle": 0.0,
        "smug": 0.06,
        "panicked": 0.03,
        "defiant": 0.0,
        "mutinous": 0.0,
    }.get(mood, 0.0)
    root.rotation_euler = Euler(tilt)
    root.location = Vector((0.0, 0.0, lift))


def hex_rgb(value: str) -> tuple[float, float, float]:
    raw = value.lstrip("#")
    return tuple(int(raw[i : i + 2], 16) / 255.0 for i in (0, 2, 4))  # type: ignore[return-value]


def shade(color: tuple[float, float, float], factor: float) -> tuple[float, float, float]:
    return tuple(max(0.0, min(1.0, c * factor)) for c in color)  # type: ignore[return-value]


def mix(a: tuple[float, float, float], b: tuple[float, float, float], t: float) -> tuple[float, float, float]:
    return tuple(a[i] * (1.0 - t) + b[i] * t for i in range(3))  # type: ignore[return-value]


def ensure_objects(objs: Iterable) -> None:
    for obj in objs:
        if obj.name not in bpy.context.scene.objects:
            bpy.context.scene.collection.objects.link(obj)
