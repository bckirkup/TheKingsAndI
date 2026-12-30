"""Readable figurines for military, 1776, medieval, and corporate worlds."""

from __future__ import annotations

import math

from faces import add_face
from geom import (
    apply_mood,
    cone,
    cube,
    cylinder,
    empty_root,
    material,
    parent_loose_to,
    sphere,
)


def build_figure(role: str, side: str, mood: str, palette: dict, kit: str) -> None:
    cloth = material("cloth", palette["white"] if side == "w" else palette["black"], 0.5)
    trim = material("trim", palette["trim_w"] if side == "w" else palette["trim_b"], 0.4)
    skin = material("skin", palette["skin_w"] if side == "w" else palette["skin_b"], 0.55)
    metal = material("metal", palette["metal"], 0.28, 0.65)
    accent = material("accent", palette["accent"], 0.4)
    root = empty_root()

    cylinder("base", (0, 0, 0.06), 0.58, 0.12, trim)
    cube("boot_l", (-0.14, 0.02, 0.22), (0.16, 0.28, 0.18), cloth)
    cube("boot_r", (0.14, 0.02, 0.22), (0.16, 0.28, 0.18), cloth)
    cube("leg_l", (-0.13, 0.0, 0.52), (0.14, 0.16, 0.46), cloth)
    cube("leg_r", (0.13, 0.0, 0.52), (0.14, 0.16, 0.46), cloth)
    cube("torso", (0, 0, 1.00), (0.46, 0.28, 0.58), cloth)
    cube("belt", (0, 0, 0.76), (0.50, 0.30, 0.08), trim)
    sphere("head", (0, 0, 1.48), 0.26, skin)
    arm_l = cube("arm_l", (-0.34, 0.0, 1.00), (0.14, 0.14, 0.46), cloth)
    arm_r = cube("arm_r", (0.34, 0.0, 1.00), (0.14, 0.14, 0.46), cloth)
    _pose_arms(arm_l, arm_r, mood)

    _hat(role, kit, cloth, trim, metal, accent)
    _prop(role, kit, cloth, trim, metal, accent)
    add_face(mood, (0.0, 0.0, 1.48), 0.26, side, on_skin=True)

    parent_loose_to(root)
    _rank_scale(root, role)
    apply_mood(root, mood, figurative=True)


def _hat(role: str, kit: str, cloth, trim, metal, accent) -> None:
    if kit == "corporate":
        if role == "King":
            cube("hair", (0, 0.02, 1.74), (0.42, 0.38, 0.12), trim)
        elif role == "Queen":
            sphere("bun", (0, 0.12, 1.72), 0.12, trim)
        elif role == "Rook":
            cube("cap", (0, 0, 1.76), (0.44, 0.42, 0.10), metal)
        elif role == "Bishop":
            cube("part", (0, 0, 1.74), (0.40, 0.36, 0.08), trim)
        elif role == "Knight":
            cube("visor", (0, -0.10, 1.78), (0.40, 0.16, 0.08), accent)
        else:
            cube("badge", (0.16, -0.18, 1.10), (0.10, 0.04, 0.12), accent)
        return

    if kit == "medieval":
        if role == "King":
            cylinder("crown", (0, 0, 1.80), 0.26, 0.12, metal)
            for i, x in enumerate((-0.16, 0.0, 0.16)):
                cone(f"point{i}", (x, 0, 1.94), 0.05, 0.16, metal)
        elif role == "Queen":
            torus_like = cylinder("circlet", (0, 0, 1.76), 0.25, 0.06, metal)
            torus_like.scale = (1, 1, 1)
        elif role == "Bishop":
            cone("mitre", (0, 0, 1.88), 0.22, 0.36, cloth)
        elif role == "Knight":
            cylinder("helm", (0, 0, 1.80), 0.30, 0.16, metal)
        elif role == "Rook":
            cylinder("kettle", (0, 0, 1.74), 0.30, 0.10, metal)
        else:
            cylinder("cap", (0, 0, 1.74), 0.24, 0.10, cloth)
        return

    # military / 1776
    if role == "King":
        cylinder("bicorne" if kit == "1776" else "peak", (0, 0, 1.78), 0.28, 0.12, trim)
        cube("plume", (0, 0.02, 1.94), (0.08, 0.08, 0.22), accent)
    elif role == "Queen":
        cylinder("shako", (0, 0, 1.80), 0.24, 0.22, trim)
        cube("lace", (0, -0.20, 1.70), (0.30, 0.06, 0.08), metal)
    elif role == "Rook":
        cylinder("helm", (0, 0, 1.76), 0.28, 0.16, metal)
    elif role == "Bishop":
        cube("chaplain", (0, 0, 1.76), (0.42, 0.38, 0.10), cloth)
        cube("cross", (0, -0.20, 1.18), (0.06, 0.04, 0.16), metal)
    elif role == "Knight":
        cylinder("helm", (0, 0, 1.76), 0.26, 0.14, metal)
        cube("crest", (0, 0, 1.90), (0.08, 0.28, 0.16), accent)
    else:
        cylinder("cap", (0, 0, 1.74), 0.25, 0.10, cloth)
        if kit == "1776":
            cube("brim", (0, -0.04, 1.70), (0.48, 0.42, 0.04), cloth)


def _prop(role: str, kit: str, cloth, trim, metal, accent) -> None:
    if role == "King":
        cylinder("staff", (0.42, -0.08, 1.05), 0.035, 1.5, metal)
        cube("standard", (0.42, -0.08, 1.78), (0.04, 0.28, 0.22), accent)
    elif role == "Queen":
        if kit == "corporate":
            cube("tablet", (0.40, -0.16, 1.05), (0.04, 0.22, 0.30), metal)
        else:
            cylinder("saber", (0.42, -0.10, 0.95), 0.03, 1.15, metal, rot=(math.radians(12), 0, 0))
    elif role == "Rook":
        cube("shield", (-0.46, -0.10, 0.95), (0.08, 0.36, 0.50), metal)
    elif role == "Bishop":
        cube("book", (0.40, -0.14, 0.98), (0.08, 0.22, 0.28), trim)
    elif role == "Knight":
        if kit == "corporate":
            cube("satchel", (0.40, 0.08, 0.92), (0.16, 0.22, 0.24), trim)
        else:
            cylinder("lance", (0.46, -0.20, 1.10), 0.03, 1.6, metal, rot=(math.radians(28), 0, math.radians(-8)))
            sphere("horse", (0.0, 0.28, 0.70), 0.28, cloth)
    elif role == "Pawn":
        cylinder("pike", (0.38, -0.06, 1.05), 0.025, 1.55, metal)


def _pose_arms(arm_l, arm_r, mood: str) -> None:
    if mood == "smug":
        arm_r.rotation_euler = (math.radians(-18), 0.0, math.radians(-12))
        arm_r.location.z += 0.06
    elif mood == "panicked":
        arm_l.rotation_euler = (math.radians(-70), 0.0, math.radians(18))
        arm_r.rotation_euler = (math.radians(-70), 0.0, math.radians(-18))
        arm_l.location.z += 0.16
        arm_r.location.z += 0.16
    elif mood == "defiant":
        arm_l.rotation_euler = (math.radians(18), 0.0, math.radians(-28))
        arm_r.rotation_euler = (math.radians(18), 0.0, math.radians(28))
    elif mood == "mutinous":
        arm_r.rotation_euler = (math.radians(-110), 0.0, math.radians(-8))
        arm_r.location.z += 0.22
        arm_l.rotation_euler = (math.radians(12), 0.0, math.radians(16))


def _rank_scale(root, role: str) -> None:
    scale = {
        "King": 1.12,
        "Queen": 1.08,
        "Rook": 1.04,
        "Bishop": 1.02,
        "Knight": 1.06,
        "Pawn": 0.92,
    }[role]
    root.scale = (scale, scale, scale)
