"""Readable figurines for military, 1776, medieval, and corporate worlds."""

from __future__ import annotations

import math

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
    sphere("head", (0, 0, 1.46), 0.22, skin)
    cube("arm_l", (-0.34, 0.0, 1.00), (0.14, 0.14, 0.46), cloth)
    cube("arm_r", (0.34, 0.0, 1.00), (0.14, 0.14, 0.46), cloth)

    _hat(role, kit, cloth, trim, metal, accent)
    _prop(role, kit, cloth, trim, metal, accent)

    parent_loose_to(root)
    _rank_scale(root, role)
    apply_mood(root, mood, figurative=True)


def _hat(role: str, kit: str, cloth, trim, metal, accent) -> None:
    if kit == "corporate":
        if role == "King":
            cube("hair", (0, 0.02, 1.64), (0.40, 0.36, 0.12), trim)
        elif role == "Queen":
            sphere("bun", (0, 0.12, 1.62), 0.12, trim)
        elif role == "Rook":
            cube("cap", (0, 0, 1.66), (0.42, 0.40, 0.10), metal)
        elif role == "Bishop":
            cube("part", (0, 0, 1.64), (0.38, 0.34, 0.08), trim)
        elif role == "Knight":
            cube("visor", (0, -0.16, 1.58), (0.36, 0.10, 0.08), accent)
        else:
            cube("badge", (0.16, -0.18, 1.10), (0.10, 0.04, 0.12), accent)
        return

    if kit == "medieval":
        if role == "King":
            cylinder("crown", (0, 0, 1.70), 0.24, 0.12, metal)
            for i, x in enumerate((-0.16, 0.0, 0.16)):
                cone(f"point{i}", (x, 0, 1.84), 0.05, 0.16, metal)
        elif role == "Queen":
            torus_like = cylinder("circlet", (0, 0, 1.66), 0.23, 0.06, metal)
            torus_like.scale = (1, 1, 1)
        elif role == "Bishop":
            cone("mitre", (0, 0, 1.78), 0.20, 0.36, cloth)
        elif role == "Knight":
            sphere("helm", (0, 0, 1.52), 0.26, metal)
            cube("visor", (0, -0.18, 1.50), (0.28, 0.08, 0.10), trim)
        elif role == "Rook":
            cylinder("kettle", (0, 0, 1.64), 0.28, 0.10, metal)
        else:
            cylinder("cap", (0, 0, 1.64), 0.22, 0.10, cloth)
        return

    # military / 1776
    if role == "King":
        cylinder("bicorne" if kit == "1776" else "peak", (0, 0, 1.68), 0.26, 0.12, trim)
        cube("plume", (0, 0.02, 1.84), (0.08, 0.08, 0.22), accent)
    elif role == "Queen":
        cylinder("shako", (0, 0, 1.70), 0.22, 0.22, trim)
        cube("lace", (0, -0.18, 1.62), (0.28, 0.06, 0.08), metal)
    elif role == "Rook":
        cylinder("helm", (0, 0, 1.66), 0.26, 0.16, metal)
    elif role == "Bishop":
        cube("chaplain", (0, 0, 1.66), (0.40, 0.36, 0.10), cloth)
        cube("cross", (0, -0.20, 1.18), (0.06, 0.04, 0.16), metal)
    elif role == "Knight":
        cylinder("helm", (0, 0, 1.66), 0.24, 0.14, metal)
        cube("crest", (0, 0, 1.80), (0.08, 0.28, 0.16), accent)
    else:
        cylinder("cap", (0, 0, 1.64), 0.23, 0.10, cloth)
        if kit == "1776":
            cube("brim", (0, -0.04, 1.60), (0.46, 0.40, 0.04), cloth)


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
