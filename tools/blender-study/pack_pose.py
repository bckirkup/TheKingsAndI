"""Mood overlay and black-side palettes for the study pack renderer.

Study builders still author an idle pose per role. During a pack render the
current game mood is installed here so every newly built Mood picks up the
matching `moods.py` face and body pose, while grip arms stay on the role's
props. One-cast sets recolor cloth, leather, metal, and wood for the black
side. Regimental 1776 keeps its two authored casts.
"""

from __future__ import annotations

from dataclasses import fields, replace

from moods import MOODS, Mood

CURRENT_MOOD = "idle"
CURRENT_SIDE = "white"
CURRENT_SET = "military"
_SKIP_OVERLAY = False
_HOOKED = False

# Names that should keep their authored colour on the black side.
_KEEP_PREFIXES = (
    "Skin",
    "Lip",
    "Eye",
    "Iris",
    "Shadow",
    "Mouth",
    "Tongue",
    "Teeth",
    "Hair",
    "Brow",
    "Moustache",
    "Fur",
    "Mane",
)

# Per-set black-side remap: darken and shift toward the opposing cloth.
_BLACK_SHIFT = {
    "military": (0.62, 0.58, 0.52),
    "medieval": (0.55, 0.62, 0.78),
    "corporate": (0.48, 0.50, 0.58),
    "classic_staunton": (0.42, 0.40, 0.46),
    "classic_purist": (0.28, 0.22, 0.18),
}


def overlay_mood(base: Mood, mood_name: str) -> Mood:
    """Port a `moods.py` pose onto a role's authored idle pose."""
    if mood_name == "idle" or mood_name not in MOODS:
        return base
    src = MOODS[mood_name]
    right = base.right if base.right.hand == "grip" else src.right
    left = base.left if base.left.hand == "grip" else src.left
    return replace(
        base,
        face=src.face,
        head=src.head,
        lean=src.lean,
        stance=src.stance,
        crouch=src.crouch,
        cap_tilt=src.cap_tilt,
        right=right,
        left=left,
    )


def _keep_material(name: str) -> bool:
    return name.startswith(_KEEP_PREFIXES)


def blacken_hex(color: str, set_id: str) -> str:
    shift = _BLACK_SHIFT.get(set_id, (0.55, 0.55, 0.55))
    h = color.lstrip("#")
    rgb = [int(h[i : i + 2], 16) for i in (0, 2, 4)]
    out = []
    for channel, weight in zip(rgb, shift, strict=True):
        out.append(max(0, min(255, int(channel * weight))))
    return "#" + "".join(f"{c:02x}" for c in out)


def wrap_palette_for_side(pal, set_id: str, side: str) -> None:
    """Recolor newly created materials when rendering a one-cast black side."""
    if side != "black" or set_id == "regimental_1776":
        return
    orig_new = pal._new

    def _new(name, color, rough, metal=0.0):
        if not _keep_material(str(name)):
            color = blacken_hex(color, set_id)
        return orig_new(name, color, rough, metal)

    pal._new = _new


def install(mood_name: str, side: str, set_id: str) -> None:
    """Hook Mood construction so every role receives the current pack mood."""
    global CURRENT_MOOD, CURRENT_SIDE, CURRENT_SET, _HOOKED
    CURRENT_MOOD = mood_name
    CURRENT_SIDE = side
    CURRENT_SET = set_id
    if _HOOKED:
        return
    orig_init = Mood.__init__

    def hooked(self, *args, **kwargs):
        orig_init(self, *args, **kwargs)
        if _SKIP_OVERLAY or CURRENT_MOOD == "idle":
            return
        overlaid = _overlay_unhooked(self, CURRENT_MOOD)
        for field in fields(Mood):
            object.__setattr__(self, field.name, getattr(overlaid, field.name))

    Mood.__init__ = hooked  # type: ignore[method-assign]
    Mood._pack_hooked = True
    _HOOKED = True


def _overlay_unhooked(base: Mood, mood_name: str) -> Mood:
    global _SKIP_OVERLAY
    _SKIP_OVERLAY = True
    try:
        return overlay_mood(base, mood_name)
    finally:
        _SKIP_OVERLAY = False


def apply_purist_mood(mood_name: str) -> None:
    """Tilt turned pieces so the five moods are distinct stills."""
    import math

    import bpy
    from mathutils import Euler, Matrix, Vector

    tilts = {
        "idle": (0.0, 0.0, 0.0),
        "smug": (math.radians(-6), math.radians(-4), math.radians(10)),
        "panicked": (math.radians(8), math.radians(6), math.radians(-8)),
        "defiant": (math.radians(-3), 0.0, math.radians(4)),
        "mutinous": (math.radians(10), math.radians(-8), math.radians(14)),
    }
    rot = tilts.get(mood_name, tilts["idle"])
    if rot == (0.0, 0.0, 0.0):
        return
    pivot = Vector((0.0, 0.0, 0.35))
    turn = Euler(rot, "XYZ").to_matrix().to_4x4()
    xform = Matrix.Translation(pivot) @ turn @ Matrix.Translation(-pivot)
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.matrix_world = xform @ obj.matrix_world
