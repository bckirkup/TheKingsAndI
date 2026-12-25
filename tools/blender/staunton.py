"""Turned Staunton-like pieces. Purist uses the same bodies with quieter trim."""

from __future__ import annotations

import math

from faces import add_face
from geom import apply_mood, cone, cube, cylinder, empty_root, material, parent_loose_to, sphere, torus


def build_staunton(role: str, side: str, mood: str, palette: dict, ornate: bool) -> None:
    body = material("body", palette["white"] if side == "w" else palette["black"], 0.38)
    trim = material("trim", palette["trim_w"] if side == "w" else palette["trim_b"], 0.32, 0.15)
    accent = material("accent", palette["accent"], 0.35, 0.2)
    root = empty_root()

    cylinder("base", (0, 0, 0.08), 0.62, 0.16, body)
    cylinder("foot", (0, 0, 0.20), 0.50, 0.10, body)
    torus("ring", (0, 0, 0.28), 0.42, 0.045, trim)

    if role == "Pawn":
        cylinder("stem", (0, 0, 0.62), 0.20, 0.62, body)
        sphere("head", (0, 0, 1.08), 0.28, body)
        add_face(mood, (0.0, 0.0, 1.08), 0.28, side, on_skin=False)
        if ornate:
            torus("collar", (0, 0, 0.90), 0.18, 0.03, trim)
    elif role == "Rook":
        cylinder("tower", (0, 0, 0.78), 0.38, 0.95, body)
        add_face(mood, (0.0, -0.10, 1.02), 0.30, side, on_skin=False)
        cylinder("crown", (0, 0, 1.30), 0.44, 0.16, body)
        for i, x in enumerate((-0.28, 0.0, 0.28)):
            cube(f"merlon{i}", (x, 0.0, 1.46), (0.16, 0.16, 0.18), body)
            cube(f"merlonb{i}", (0.0, x, 1.46), (0.16, 0.16, 0.18), body)
    elif role == "Knight":
        cylinder("neck", (0.02, 0.04, 0.78), 0.22, 0.85, body, rot=(math.radians(18), 0, 0))
        sphere("chest", (0.0, -0.02, 0.70), 0.32, body)
        cube("head", (0.0, -0.28, 1.22), (0.28, 0.46, 0.30), body, rot=(math.radians(-18), 0, 0))
        cube("snout", (0.0, -0.52, 1.08), (0.18, 0.28, 0.16), body)
        cone("ear_l", (-0.10, -0.18, 1.46), 0.07, 0.22, body)
        cone("ear_r", (0.10, -0.18, 1.46), 0.07, 0.22, body)
        cube("mane", (0.0, 0.08, 1.18), (0.10, 0.28, 0.42), trim)
        add_face(mood, (0.0, -0.42, 1.20), 0.18, side, on_skin=False)
    elif role == "Bishop":
        cylinder("stem", (0, 0, 0.78), 0.24, 0.95, body)
        sphere("mitre", (0, 0, 1.38), 0.30, body)
        cone("tip", (0, 0, 1.68), 0.16, 0.28, body)
        cube("slit", (0.12, -0.24, 1.50), (0.05, 0.08, 0.22), accent)
        add_face(mood, (0.0, -0.02, 1.34), 0.28, side, on_skin=False)
        if ornate:
            torus("collar", (0, 0, 1.12), 0.22, 0.035, trim)
    elif role == "Queen":
        cylinder("stem", (0, 0, 0.82), 0.26, 1.05, body)
        sphere("orb", (0, 0, 1.46), 0.28, body)
        add_face(mood, (0.0, 0.0, 1.46), 0.28, side, on_skin=False)
        torus("coronet", (0, 0, 1.62), 0.26, 0.05, trim)
        for i in range(8):
            ang = i * math.tau / 8
            sphere(
                f"pearl{i}",
                (math.cos(ang) * 0.26, math.sin(ang) * 0.26, 1.70),
                0.055,
                trim,
            )
        sphere("tip", (0, 0, 1.84), 0.08, accent)
    elif role == "King":
        cylinder("stem", (0, 0, 0.88), 0.28, 1.15, body)
        sphere("orb", (0, 0, 1.56), 0.30, body)
        add_face(mood, (0.0, 0.0, 1.50), 0.28, side, on_skin=False)
        torus("crown", (0, 0, 1.74), 0.28, 0.05, trim)
        cube("cross_v", (0, 0, 2.02), (0.08, 0.08, 0.36), accent)
        cube("cross_h", (0, 0, 2.08), (0.26, 0.08, 0.08), accent)
        if not ornate:
            # Purist keeps the cross but drops extra jewelry.
            pass
    else:
        raise ValueError(f"unknown role {role}")

    parent_loose_to(root)
    apply_mood(root, mood, figurative=False)
