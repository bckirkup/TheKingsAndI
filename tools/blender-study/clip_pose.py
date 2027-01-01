"""Arena clip poses for the study pack renderer.

Mood stills stay the idle board contract. Each clip is a short sequence of
body overlays on the role's authored idle pose. Arms stay on the role's props.

Walk, capture, and mourn keep one facing: lean twist stays near zero, and
head yaw is an offset from the role's authored yaw. A forward lean past
about 8 degrees, or a near-level head pitch, drops a peaked cap or top hat
over the face and reads as a turn-away. Those clips keep the chin well up
and put the motion in a readable stride, lunge, kneel, or crouch.

Refuse, victory, and promote have to change the silhouette. A few degrees
of head yaw or lean still reads as idle after the 256×320 fit, so refuse
shakes the head and plants the stance, victory leans back and widens the
stand, and promote crouches then rises. Arms stay on the role's props.

Gowns, robes, parachutes, bicycles, and mounted horses hide a planted
stance. Those roles use a stronger refuse overlay: frame 00 stays tall
and leans one way, frame 03 crouches and leans the other. A Regimental
knight victim also drops and bows the horse so the surrender is not only
a rider crouch.
"""

from __future__ import annotations

from dataclasses import replace

from moods import Mood

CLIP_IDS = (
    "enter",
    "walk",
    "refuse",
    "capture_victor",
    "capture_victim",
    "promote",
    "desert",
    "victory",
    "mourn",
)
PURIST_CLIP_IDS = (
    "enter",
    "place",
    "slide",
    "refuse",
    "tip",
    "promote",
    "desert",
    "victory",
    "mourn",
)
CLIP_FRAME_COUNT = 4

# head is (pitch, roll, yaw_delta). Negative pitch lifts the chin so a cap
# or helm does not cover the face. yaw_delta is added to the role's authored yaw.
# Lean pitch stays at or below 6 on capture and mourn so a cap or top hat
# does not cover the face from the locked board camera. Lean twist stays
# near zero so the figure does not turn around.
# The Regimental tricorn is wider than a peaked cap. A forward lean of 4
# degrees or more drops the brim over the face, which reads as a turn-away
# even though the body still faces the camera. Face-forward clips keep that
# lean at 2 and the chin up.
_CLIP_FRAMES: dict[str, tuple[dict[str, object], ...]] = {
    "enter": (
        {
            "crouch": 0.18,
            "lean": (6, 0, 0),
            "stance": (0.18, 0.08, -0.10),
            "head": (-4, 0, 0),
        },
        {
            "crouch": 0.10,
            "lean": (3, 0, 0),
            "stance": (0.16, 0.04, -0.06),
            "head": (-5, 0, 0),
        },
        {"crouch": 0.04, "lean": (1, 0, 0), "head": (-4, 0, 0)},
        {"head": (-3, 0, 0)},
    ),
    "walk": (
        {
            "stance": (0.28, -0.28, 0.26),
            "lean": (6, -3, 0),
            "crouch": 0.03,
            "head": (-4, 0, 0),
        },
        {
            "stance": (0.18, -0.04, 0.02),
            "lean": (2, 0, 0),
            "crouch": 0.16,
            "head": (-6, 0, 0),
        },
        {
            "stance": (0.28, 0.26, -0.28),
            "lean": (6, 3, 0),
            "crouch": 0.03,
            "head": (-4, 0, 0),
        },
        {
            "stance": (0.17, 0.02, -0.04),
            "lean": (2, 0, 0),
            "crouch": 0.15,
            "head": (-6, 0, 0),
        },
    ),
    "refuse": (
        {
            "head": (-8, 0, 32),
            "lean": (-6, 0, 0),
            "stance": (0.24, 0.14, -0.18),
            "crouch": 0.08,
        },
        {
            "head": (-6, 0, -30),
            "lean": (-8, 0, 0),
            "stance": (0.26, -0.16, 0.20),
            "crouch": 0.12,
        },
        {
            "head": (-8, 0, 36),
            "lean": (-6, 0, 0),
            "stance": (0.24, 0.16, -0.20),
            "crouch": 0.10,
        },
        {
            "head": (-6, 0, -26),
            "lean": (-7, 0, 0),
            "stance": (0.22, -0.12, 0.16),
            "crouch": 0.08,
        },
    ),
    "capture_victor": (
        {
            "lean": (4, 0, 0),
            "stance": (0.24, -0.12, 0.10),
            "head": (-8, 0, 0),
            "crouch": 0.04,
        },
        {
            "lean": (6, 0, 0),
            "stance": (0.36, -0.34, 0.26),
            "head": (-12, 0, 0),
            "crouch": 0.18,
        },
        {
            "lean": (6, 0, 0),
            "stance": (0.34, -0.30, 0.22),
            "head": (-12, 0, 0),
            "crouch": 0.16,
        },
        {
            "lean": (4, 0, 0),
            "stance": (0.26, -0.14, 0.10),
            "head": (-10, 0, 0),
            "crouch": 0.08,
        },
    ),
    "capture_victim": (
        {
            "crouch": 0.22,
            "lean": (3, 0, 0),
            "head": (-14, 0, 0),
            "stance": (0.22, 0.06, -0.08),
        },
        {
            "crouch": 0.34,
            "lean": (4, 0, 0),
            "head": (-16, 0, 0),
            "stance": (0.26, 0.10, -0.12),
        },
        {
            "crouch": 0.44,
            "lean": (4, 0, 0),
            "head": (-18, 0, 0),
            "stance": (0.28, 0.12, -0.14),
        },
        {
            "crouch": 0.38,
            "lean": (3, 0, 0),
            "head": (-16, 0, 0),
            "stance": (0.26, 0.10, -0.12),
        },
    ),
    "promote": (
        {
            "crouch": 0.30,
            "lean": (4, 0, 0),
            "head": (-8, 0, 0),
            "stance": (0.22, 0.08, -0.10),
        },
        {
            "crouch": 0.12,
            "lean": (-6, 0, 0),
            "head": (-14, 0, 0),
            "stance": (0.24, 0.10, -0.12),
        },
        {
            "crouch": 0.0,
            "lean": (-14, 0, 0),
            "head": (-20, 0, 0),
            "stance": (0.28, 0.12, -0.14),
        },
        {
            "crouch": 0.0,
            "lean": (-10, 0, 0),
            "head": (-16, 0, 0),
            "stance": (0.24, 0.08, -0.10),
        },
    ),
    "desert": (
        {
            "head": (-4, 0, 18),
            "lean": (4, 0, 12),
            "stance": (0.18, -0.10, 0.08),
        },
        {
            "head": (-2, 0, 36),
            "lean": (5, 0, 24),
            "stance": (0.18, -0.14, 0.12),
        },
        {
            "head": (0, 0, 52),
            "lean": (6, 0, 36),
            "stance": (0.18, -0.16, 0.14),
        },
        {
            "head": (0, 0, 68),
            "lean": (6, 0, 46),
            "stance": (0.16, -0.12, 0.10),
        },
    ),
    "victory": (
        {
            "head": (-12, 0, 0),
            "lean": (-8, -4, 0),
            "stance": (0.26, 0.10, -0.12),
            "crouch": 0.16,
            "cap_tilt": -6,
        },
        {
            "head": (-20, 0, 0),
            "lean": (-18, -8, 0),
            "stance": (0.32, 0.16, -0.18),
            "crouch": 0.04,
            "cap_tilt": -12,
        },
        {
            "head": (-24, 0, 0),
            "lean": (-22, -10, 0),
            "stance": (0.36, 0.18, -0.20),
            "crouch": 0.0,
            "cap_tilt": -14,
        },
        {
            "head": (-20, 0, 0),
            "lean": (-16, -8, 0),
            "stance": (0.30, 0.14, -0.16),
            "crouch": 0.02,
            "cap_tilt": -10,
        },
    ),
    "mourn": (
        {"head": (-12, 0, 0), "lean": (2, 0, 0), "crouch": 0.16},
        {"head": (-16, 0, 0), "lean": (3, 0, 0), "crouch": 0.28},
        {"head": (-18, 0, 0), "lean": (3, 0, 0), "crouch": 0.40},
        {"head": (-16, 0, 0), "lean": (2, 0, 0), "crouch": 0.32},
    ),
}

# Classic Purist pieces have no limbs. Motion is a rigid transform:
# dx, dy, dz in metres, then pitch and yaw in degrees about the foot.
# Yaw stays small so the knight keeps one facing. Tip is the capture.
_PURIST_FRAMES: dict[str, tuple[tuple[float, float, float, float, float], ...]] = {
    "enter": (
        (0.0, 0.0, 0.28, 0.0, 0.0),
        (0.0, 0.0, 0.14, 0.0, 0.0),
        (0.0, 0.0, 0.04, 0.0, 0.0),
        (0.0, 0.0, 0.0, 0.0, 0.0),
    ),
    "place": (
        (0.0, 0.0, 0.22, -8.0, 0.0),
        (0.0, 0.0, 0.10, -3.0, 0.0),
        (0.0, 0.0, 0.02, 0.0, 0.0),
        (0.0, 0.0, 0.0, 0.0, 0.0),
    ),
    "slide": (
        (0.0, -0.10, 0.03, -4.0, 0.0),
        (0.0, -0.22, 0.05, -2.0, 0.0),
        (0.0, -0.12, 0.02, -3.0, 0.0),
        (0.0, 0.0, 0.0, 0.0, 0.0),
    ),
    "refuse": (
        (0.12, 0.0, 0.0, -4.0, -22.0),
        (-0.14, 0.0, 0.02, 4.0, 26.0),
        (0.10, 0.0, 0.0, -3.0, -18.0),
        (-0.06, 0.0, 0.01, 2.0, 12.0),
    ),
    "tip": (
        (0.0, 0.00, 0.00, 18.0, 0.0),
        (0.0, -0.02, 0.06, 36.0, 0.0),
        (0.0, -0.04, 0.12, 52.0, 0.0),
        (0.0, -0.04, 0.16, 62.0, 0.0),
    ),
    "promote": (
        (0.0, 0.0, -0.04, 8.0, 0.0),
        (0.0, 0.0, 0.16, -10.0, 0.0),
        (0.0, 0.0, 0.32, -14.0, 0.0),
        (0.0, 0.0, 0.18, -8.0, 0.0),
    ),
    "desert": (
        (0.08, 0.06, 0.0, 0.0, 12.0),
        (0.18, 0.14, 0.0, 0.0, 22.0),
        (0.30, 0.24, 0.0, 0.0, 32.0),
        (0.42, 0.34, 0.02, 0.0, 40.0),
    ),
    "victory": (
        (0.0, 0.0, 0.10, -12.0, 0.0),
        (0.0, 0.0, 0.24, -18.0, 0.0),
        (0.0, 0.0, 0.18, -14.0, 0.0),
        (0.0, 0.0, 0.08, -8.0, 0.0),
    ),
    "mourn": (
        (0.0, 0.0, -0.02, 10.0, 0.0),
        (0.0, 0.0, -0.06, 18.0, 0.0),
        (0.0, 0.02, -0.10, 26.0, 0.0),
        (0.0, 0.0, -0.06, 16.0, 0.0),
    ),
}

CURRENT_CLIP: str | None = None
CURRENT_FRAME = 0
CURRENT_ROLE: str | None = None

# Roles whose idle silhouette swallows the shared refuse stance.
_WEAK_REFUSE_ROLES = frozenset(
    {
        ("military", "knight"),
        ("medieval", "knight"),
        ("medieval", "queen"),
        ("medieval", "bishop"),
        ("corporate", "knight"),
        ("classic_staunton", "queen"),
        ("regimental_1776", "knight"),
    }
)

# Frame 00 stays tall. Frame 03 crouches and leans the other way so the
# two ends of the clip cannot read as the same idle pose.
_WEAK_REFUSE: tuple[dict[str, object], ...] = (
    {
        "head": (-4, -10, 52),
        "lean": (-12, -16, 0),
        "stance": (0.30, 0.20, -0.24),
        "crouch": 0.02,
    },
    {
        "head": (-10, 12, -50),
        "lean": (-8, 18, 0),
        "stance": (0.34, -0.24, 0.26),
        "crouch": 0.24,
    },
    {
        "head": (-4, -8, 56),
        "lean": (-14, -14, 0),
        "stance": (0.28, 0.18, -0.22),
        "crouch": 0.06,
    },
    {
        "head": (-12, 14, -52),
        "lean": (-6, 20, 0),
        "stance": (0.36, -0.26, 0.28),
        "crouch": 0.30,
    },
)

# Mounted riders sit on a horse. A standing crouch drops them through
# the saddle, so refuse keeps the rider seated and turns the torso and head.
_MOUNTED_REFUSE: tuple[dict[str, object], ...] = (
    {
        "head": (-4, -8, 48),
        "lean": (-10, -14, 0),
        "stance": (0.16, 0.04, -0.06),
        "crouch": 0.0,
    },
    {
        "head": (-8, 10, -46),
        "lean": (-6, 16, 0),
        "stance": (0.16, 0.04, -0.06),
        "crouch": 0.04,
    },
    {
        "head": (-4, -6, 52),
        "lean": (-12, -12, 0),
        "stance": (0.16, 0.04, -0.06),
        "crouch": 0.0,
    },
    {
        "head": (-10, 12, -50),
        "lean": (-4, 18, 0),
        "stance": (0.16, 0.04, -0.06),
        "crouch": 0.06,
    },
)

# Clips that must keep the face toward the board camera.
_FACE_FORWARD_CLIPS = frozenset(
    {
        "enter",
        "walk",
        "capture_victor",
        "capture_victim",
        "promote",
        "victory",
        "mourn",
    }
)


def clip_ids_for(set_id: str) -> tuple[str, ...]:
    return PURIST_CLIP_IDS if set_id == "classic_purist" else CLIP_IDS


def clip_frame_name(side: str, role: str, clip: str, frame: int) -> str:
    return f"{side}-{role}-{clip}-{frame:02d}.png"


def install_clip(clip: str | None, frame: int = 0, role: str | None = None) -> None:
    """Select the clip frame applied after the idle mood is built."""
    global CURRENT_CLIP, CURRENT_FRAME, CURRENT_ROLE
    known = CLIP_IDS + PURIST_CLIP_IDS
    if clip is not None and clip not in known:
        raise SystemExit(f"unknown clip {clip}; choose from {', '.join(known)}")
    if frame < 0 or frame >= CLIP_FRAME_COUNT:
        raise SystemExit(f"clip frame must be 0..{CLIP_FRAME_COUNT - 1}")
    CURRENT_CLIP = clip
    CURRENT_FRAME = frame
    CURRENT_ROLE = role


def _keep_tricorn_face(pose: dict[str, object]) -> dict[str, object]:
    """Keep a Regimental face visible when the tricorn would cover it."""
    import pack_pose

    if pack_pose.CURRENT_SET != "regimental_1776":
        return pose
    if CURRENT_CLIP not in _FACE_FORWARD_CLIPS:
        return pose
    kept = dict(pose)
    lean = kept.get("lean")
    if isinstance(lean, tuple) and lean[0] > 2:
        kept["lean"] = (2, lean[1], lean[2])
    head = kept.get("head")
    if isinstance(head, tuple) and head[0] > -6:
        kept["head"] = (-6, head[1], head[2])
    return kept


def _weak_refuse(pose: dict[str, object]) -> dict[str, object]:
    """Give gowned, mounted, and prop-heavy roles a refuse that changes pose."""
    import pack_pose

    if CURRENT_CLIP != "refuse":
        return pose
    if (pack_pose.CURRENT_SET, CURRENT_ROLE) not in _WEAK_REFUSE_ROLES:
        return pose
    if CURRENT_ROLE == "knight" and pack_pose.CURRENT_SET in (
        "medieval",
        "regimental_1776",
    ):
        return dict(_MOUNTED_REFUSE[CURRENT_FRAME])
    return dict(_WEAK_REFUSE[CURRENT_FRAME])


def _regimental_surrender(pose: dict[str, object]) -> dict[str, object]:
    """Drop a Regimental victim into a kneel the tricorn cap would otherwise flatten."""
    import pack_pose

    if pack_pose.CURRENT_SET != "regimental_1776" or CURRENT_CLIP != "capture_victim":
        return pose
    kept = dict(pose)
    if CURRENT_ROLE == "knight":
        # The horse bow is applied after the build. The rider slumps with it.
        kept["crouch"] = (0.08, 0.16, 0.24, 0.20)[CURRENT_FRAME]
        kept["stance"] = (0.16, 0.04, -0.06)
        kept["lean"] = (
            (4, -8, 0),
            (6, -12, 0),
            (8, -14, 0),
            (6, -12, 0),
        )[CURRENT_FRAME]
        kept["head"] = (
            (-4, 8, -12),
            (-2, 10, -18),
            (0, 12, -22),
            (-2, 10, -18),
        )[CURRENT_FRAME]
        return kept
    crouch = (0.40, 0.50, 0.58, 0.50)[CURRENT_FRAME]
    stance = (
        (0.30, 0.14, -0.16),
        (0.34, 0.16, -0.18),
        (0.36, 0.18, -0.20),
        (0.34, 0.16, -0.18),
    )[CURRENT_FRAME]
    kept["crouch"] = crouch
    kept["stance"] = stance
    kept["lean"] = (2, 0, 0)
    kept["head"] = (-8, 0, 0)
    return kept


def overlay_clip(base: Mood) -> Mood:
    """Apply the current clip frame onto a role's authored idle pose."""
    if CURRENT_CLIP is None or CURRENT_CLIP not in _CLIP_FRAMES:
        return base
    pose = _regimental_surrender(
        _weak_refuse(_keep_tricorn_face(_CLIP_FRAMES[CURRENT_CLIP][CURRENT_FRAME]))
    )
    updates: dict[str, object] = {}
    if "head" in pose:
        pitch, roll, yaw_delta = pose["head"]  # type: ignore[misc]
        updates["head"] = (pitch, roll, base.head[2] + yaw_delta)
    for key in ("lean", "stance", "crouch", "cap_tilt"):
        if key in pose:
            updates[key] = pose[key]
    if not updates:
        return base
    import pack_pose

    pack_pose._SKIP_OVERLAY = True
    try:
        return replace(base, **updates)
    finally:
        pack_pose._SKIP_OVERLAY = False


def apply_purist_clip() -> None:
    """Move a turned piece for the current Classic Purist clip frame."""
    if CURRENT_CLIP is None:
        return
    frames = _PURIST_FRAMES.get(CURRENT_CLIP)
    if frames is None:
        raise SystemExit(f"classic_purist has no clip {CURRENT_CLIP}")
    dx, dy, dz, pitch, yaw = frames[CURRENT_FRAME]
    if (dx, dy, dz, pitch, yaw) == (0.0, 0.0, 0.0, 0.0, 0.0):
        return
    import math

    import bpy
    from mathutils import Euler, Matrix, Vector

    pivot = Vector((0.0, 0.0, 0.02))
    turn = (
        Euler((math.radians(pitch), 0.0, math.radians(yaw)), "XYZ")
        .to_matrix()
        .to_4x4()
    )
    xform = (
        Matrix.Translation((dx, dy, dz))
        @ Matrix.Translation(pivot)
        @ turn
        @ Matrix.Translation(-pivot)
    )
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.matrix_world = xform @ obj.matrix_world


def _mesh_max_z(obj) -> float:
    zs = [(obj.matrix_world @ v.co).z for v in obj.data.vertices]
    return max(zs) if zs else 0.0


def _mount_clip_xform():
    """Bow and lower a Regimental horse and rider into a surrender."""
    import math

    import pack_pose
    from mathutils import Matrix, Vector

    if CURRENT_ROLE != "knight":
        return None
    if CURRENT_CLIP != "capture_victim" or pack_pose.CURRENT_SET != "regimental_1776":
        return None

    # The mounted cast uses a -35 degree board turn.
    turn = math.radians(-35)
    lateral = Vector((math.cos(turn), math.sin(turn), 0.0))
    pivot = Vector((0.0, 0.0, 0.06))

    pitch = (10.0, 18.0, 26.0, 22.0)[CURRENT_FRAME]
    drop = (0.03, 0.08, 0.14, 0.11)[CURRENT_FRAME]
    # Positive pitch around the horse's lateral axis drops the nose.
    bow = Matrix.Rotation(math.radians(pitch), 4, lateral)
    return (
        Matrix.Translation((0.0, 0.0, -drop))
        @ Matrix.Translation(pivot)
        @ bow
        @ Matrix.Translation(-pivot)
    )


def apply_mount_clip() -> None:
    """Move a mounted horse and rider after the idle cast is built."""
    xform = _mount_clip_xform()
    if xform is None:
        return
    import bpy

    for obj in bpy.context.scene.objects:
        if obj.parent is not None:
            continue
        if obj.type == "EMPTY" and obj.name.startswith("HeadPivot"):
            obj.matrix_world = xform @ obj.matrix_world
        elif obj.type == "MESH" and _mesh_max_z(obj) > 0.16:
            obj.data.transform(xform)
            obj.data.update()
