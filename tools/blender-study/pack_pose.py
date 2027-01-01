"""Mood overlay and black-side palettes for the study pack renderer.

Study builders still author an idle pose per role. During a pack render the
current game mood is installed here so every newly built Mood picks up the
matching `moods.py` face and body pose, while the role's authored arms stay
on its props. One-cast sets recolor cloth, leather, metal, and wood for the
black side. Regimental 1776 keeps its two authored casts.
"""

from __future__ import annotations

from dataclasses import fields, replace

from moods import MOODS, Mood

CURRENT_MOOD = "idle"
CURRENT_SIDE = "white"
CURRENT_SET = "military"
_SKIP_OVERLAY = False
_HOOKED = False
_PALETTE_PATCHED = False
_PALETTE_ORIG: dict = {}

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
    """Port a `moods.py` face and body onto a role's authored idle pose.

    Study roles hold their own props (swagger stick, shell, book, rifle) with
    grip, brace, raise, or carry arms. Those arms stay; `moods.py` arms are
    musket poses and must not replace them.
    """
    if mood_name == "idle" or mood_name not in MOODS:
        return base
    src = MOODS[mood_name]
    return replace(
        base,
        face=src.face,
        head=src.head,
        lean=src.lean,
        stance=src.stance,
        crouch=src.crouch,
        cap_tilt=src.cap_tilt,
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


def _restore_palette_patches() -> None:
    global _PALETTE_PATCHED
    if not _PALETTE_PATCHED:
        return
    from materials import Palette

    import wardrobe as w

    Palette._new = _PALETTE_ORIG["new"]
    Palette._ramp = _PALETTE_ORIG["ramp"]
    Palette.cloth = _PALETTE_ORIG["cloth"]
    Palette.woodgrain = _PALETTE_ORIG["woodgrain"]
    Palette.hairmat = _PALETTE_ORIG["hairmat"]
    w.textured = _PALETTE_ORIG["textured"]
    _PALETTE_PATCHED = False


def install_side_palette(set_id: str, side: str) -> None:
    """Patch Palette factories so a one-cast black side darkens cloth ramps.

    Detail-3 cloth, wood, and textured surfaces overwrite Base Color with a
    ramp built from the original hex strings, so darkening `_new` alone leaves
    the black side looking like the white side. Patch before `Palette()`.
    """
    global _PALETTE_PATCHED
    _restore_palette_patches()
    if side != "black" or set_id == "regimental_1776":
        return
    from materials import Palette

    import wardrobe as w

    _PALETTE_ORIG.update(
        {
            "new": Palette._new,
            "ramp": Palette._ramp,
            "cloth": Palette.cloth,
            "woodgrain": Palette.woodgrain,
            "hairmat": Palette.hairmat,
            "textured": w.textured,
        }
    )

    def dark(name: str, color: str) -> str:
        if _keep_material(str(name)):
            return color
        return blacken_hex(color, set_id)

    orig_new = Palette._new
    orig_ramp = Palette._ramp
    orig_cloth = Palette.cloth
    orig_wood = Palette.woodgrain
    orig_hair = Palette.hairmat
    orig_textured = w.textured
    last_name = {"value": ""}

    def _new(self, name, color, rough, metal=0.0):
        last_name["value"] = str(name)
        return orig_new(self, name, dark(name, color), rough, metal)

    def _ramp(self, nt, fac, a, b, lo=0.35, hi=0.65):
        name = last_name["value"]
        return orig_ramp(self, nt, fac, dark(name, a), dark(name, b), lo, hi)

    def _with_orig_factories(self, fn):
        self._new = orig_new.__get__(self, Palette)
        self._ramp = orig_ramp.__get__(self, Palette)
        try:
            return fn()
        finally:
            self._new = _new.__get__(self, Palette)
            self._ramp = _ramp.__get__(self, Palette)

    def cloth(self, name, a, b):
        return _with_orig_factories(
            self, lambda: orig_cloth(self, name, dark(name, a), dark(name, b))
        )

    def woodgrain(self, name, a, b, rough=0.38):
        return _with_orig_factories(
            self, lambda: orig_wood(self, name, dark(name, a), dark(name, b), rough)
        )

    def hairmat(self, name, a, b):
        return _with_orig_factories(
            self, lambda: orig_hair(self, name, dark(name, a), dark(name, b))
        )

    def textured(pal, name, a, c, rough=0.7, scale=12, bump=0.6, kind="noise"):
        pal._new = orig_new.__get__(pal, Palette)
        pal._ramp = orig_ramp.__get__(pal, Palette)
        try:
            return orig_textured(
                pal, name, dark(name, a), dark(name, c), rough, scale, bump, kind
            )
        finally:
            pal._new = _new.__get__(pal, Palette)
            pal._ramp = _ramp.__get__(pal, Palette)

    Palette._new = _new
    Palette._ramp = _ramp
    Palette.cloth = cloth
    Palette.woodgrain = woodgrain
    Palette.hairmat = hairmat
    w.textured = textured
    _PALETTE_PATCHED = True


def wrap_palette_for_side(pal, set_id: str, side: str) -> None:
    """Compatibility wrapper: palette factories must be patched before Palette()."""
    install_side_palette(set_id, side)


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
        if _SKIP_OVERLAY:
            return
        posed = self
        if CURRENT_MOOD != "idle":
            posed = _overlay_unhooked(self, CURRENT_MOOD)
        from clip_pose import overlay_clip

        posed = overlay_clip(posed)
        if posed is self:
            return
        for field in fields(Mood):
            object.__setattr__(self, field.name, getattr(posed, field.name))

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


def fit_pack_figure(set_id: str, side: str, role: str) -> None:
    """Shrink musket figures whose mood poses leave the locked board frame.

    Hessian bishop and pawn, and the Continental militiaman, carry a full-length
    musket. Smug, panicked, and mutinous poses push the barrel or bayonet
    through the 512×640 pack frame. Scaling the assembled figure about the
    origin keeps the idle silhouette family and brings those stills inside
    the camera. The sprite pipeline then trims and fits the tile as usual.
    """
    scale = None
    if set_id == "regimental_1776" and side == "black" and role in ("bishop", "pawn"):
        scale = 0.78
    elif set_id == "regimental_1776" and side == "white" and role == "pawn":
        scale = 0.95
    if scale is None:
        return
    import bpy
    from mathutils import Matrix

    shrink = Matrix.Scale(scale, 4)
    for obj in bpy.context.scene.objects:
        if obj.parent is None:
            obj.matrix_world = shrink @ obj.matrix_world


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
