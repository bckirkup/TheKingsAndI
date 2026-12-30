"""LEGO-scale mood faces. Features stay large enough to read on a board tile."""

from __future__ import annotations

import math

from geom import cube, material, sphere

INK_DARK = (0.05, 0.04, 0.04)
INK_LIGHT = (0.98, 0.96, 0.90)


def face_ink(side: str, on_skin: bool):
    color = INK_DARK if on_skin or side == "w" else INK_LIGHT
    return material("face_ink", color, 0.32)


def add_face(
    mood: str,
    origin: tuple[float, float, float],
    radius: float,
    side: str,
    *,
    on_skin: bool,
) -> None:
    """Stamp a readable expression on the camera-facing side of a head."""
    ink = face_ink(side, on_skin)
    ox, oy, oz = origin
    front = oy - radius * 0.98
    eye_dx = radius * 0.36
    eye_z = oz + radius * 0.16
    eye_r = radius * (0.26 if mood == "panicked" else 0.20)
    brow_z = eye_z + radius * 0.28
    mouth_z = oz - radius * 0.32

    _eye("eye_l", (ox - eye_dx, front, eye_z), eye_r, ink, mood)
    _eye("eye_r", (ox + eye_dx, front, eye_z), eye_r, ink, mood)
    _brows(mood, ox, front, brow_z, eye_dx, radius, ink)
    _mouth(mood, ox, front, mouth_z, radius, ink)
    if mood == "panicked":
        sphere("sweat", (ox + radius * 0.62, front + radius * 0.08, oz + radius * 0.42), radius * 0.10, ink)


def _eye(name: str, loc, radius: float, ink, mood: str) -> None:
    eye = sphere(name, loc, radius, ink, segments=16)
    if mood == "defiant":
        eye.scale = (1.15, 0.55, 0.55)
    elif mood == "smug":
        eye.scale = (1.05, 0.55, 0.70)
    elif mood == "mutinous":
        eye.scale = (1.20, 0.55, 0.48)
    else:
        eye.scale = (1.0, 0.55, 1.05)


def _brows(mood: str, ox: float, front: float, brow_z: float, eye_dx: float, radius: float, ink) -> None:
    width = radius * 0.42
    thick = radius * 0.10
    depth = radius * 0.10
    left = cube("brow_l", (ox - eye_dx, front, brow_z), (width, depth, thick), ink)
    right = cube("brow_r", (ox + eye_dx, front, brow_z), (width, depth, thick), ink)
    if mood == "smug":
        left.location.z += radius * 0.10
        left.rotation_euler = (0.0, 0.0, math.radians(-18))
        right.rotation_euler = (0.0, 0.0, math.radians(8))
    elif mood == "panicked":
        left.location.z += radius * 0.12
        right.location.z += radius * 0.12
        left.rotation_euler = (0.0, 0.0, math.radians(22))
        right.rotation_euler = (0.0, 0.0, math.radians(-22))
    elif mood == "defiant":
        left.rotation_euler = (0.0, 0.0, math.radians(-28))
        right.rotation_euler = (0.0, 0.0, math.radians(28))
    elif mood == "mutinous":
        left.location.z -= radius * 0.04
        right.location.z -= radius * 0.04
        left.rotation_euler = (0.0, 0.0, math.radians(-36))
        right.rotation_euler = (0.0, 0.0, math.radians(36))


def _mouth(mood: str, ox: float, front: float, mouth_z: float, radius: float, ink) -> None:
    if mood == "idle":
        _arc("mouth", ox, front, mouth_z, radius * 0.28, radius * 0.055, ink, smile=True)
        return
    if mood == "smug":
        _arc("mouth", ox + radius * 0.08, front, mouth_z, radius * 0.24, radius * 0.055, ink, smile=True)
        cube("smirk", (ox + radius * 0.28, front, mouth_z + radius * 0.04), (radius * 0.10, radius * 0.08, radius * 0.08), ink)
        return
    if mood == "panicked":
        mouth = sphere("mouth", (ox, front, mouth_z), radius * 0.16, ink, segments=16)
        mouth.scale = (0.85, 0.45, 1.15)
        return
    if mood == "defiant":
        cube("mouth", (ox, front, mouth_z), (radius * 0.42, radius * 0.08, radius * 0.08), ink)
        return
    if mood == "mutinous":
        cube("mouth", (ox, front, mouth_z), (radius * 0.46, radius * 0.08, radius * 0.10), ink)
        cube("tooth_l", (ox - radius * 0.10, front - radius * 0.02, mouth_z), (radius * 0.08, radius * 0.06, radius * 0.12), ink)
        cube("tooth_r", (ox + radius * 0.10, front - radius * 0.02, mouth_z), (radius * 0.08, radius * 0.06, radius * 0.12), ink)
        _arc("scowl", ox, front, mouth_z - radius * 0.02, radius * 0.30, radius * 0.05, ink, smile=False)
        return
    cube("mouth", (ox, front, mouth_z), (radius * 0.36, radius * 0.08, radius * 0.08), ink)


def _arc(prefix: str, ox: float, front: float, mouth_z: float, width: float, bead: float, ink, smile: bool) -> None:
    for i, t in enumerate((-1.0, -0.5, 0.0, 0.5, 1.0)):
        x = ox + t * width
        bend = (1.0 - t * t) * width * 0.28
        z = mouth_z + bend if smile else mouth_z - bend
        sphere(f"{prefix}{i}", (x, front, z), bead, ink, segments=12)
