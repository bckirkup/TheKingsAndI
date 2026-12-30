"""Facial expression and body pose for each of the game's five moods.

Face values are in metres on the head unless noted. Per-side pairs are
(his right, his left). Body points are in rest space: he faces -Y and his
right hand is on -X.
"""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Face:
    brow_in: tuple = (0.0, 0.0)  # raise of the inner brow
    brow_out: tuple = (0.0, 0.0)  # raise of the outer brow
    brow_arch: float = 0.002
    brow_pinch: float = 0.0  # pulls inner brows together
    lid_up: tuple = (0.24, 0.24)  # radians above eye centre
    lid_lo: tuple = (-0.40, -0.40)
    lid_tilt: float = 0.0  # positive drops the inner corner
    gaze: tuple = (0.0, 0.0)  # yaw, pitch in radians
    iris: float = 1.0
    mouth_w: float = 0.024
    corner: tuple = (0.0, 0.0)  # raise of each mouth corner
    gape: float = 0.0  # opening height
    round_mouth: float = 0.6  # lower is squarer
    teeth: float = 0.0  # fraction of the gape filled by teeth
    tache_lift: tuple = (0.0, 0.0)
    flush: float = 0.0  # negative pales the skin
    cheek: tuple = (0.0, 0.0)


@dataclass(frozen=True)
class Arm:
    elbow: tuple
    wrist: tuple
    hand: str = "open"  # open | fist | grip
    palm: tuple = (0.0, 0.0, 0.0)  # direction the palm faces
    curl: float = 0.3
    spread: float = 0.0
    scale: float = 1.0
    hold: tuple = ()  # (point, axis) to grip instead of the musket


@dataclass(frozen=True)
class Mood:
    face: Face = field(default_factory=Face)
    head: tuple = (-3, 0, 14)  # pitch (+ = chin down), roll, yaw in degrees
    lean: tuple = (0, 0, 0)  # pitch (+ = forward), roll, twist of the upper body
    stance: tuple = (0.13, 0.03, -0.05)  # half width, right foot y, left foot y
    crouch: float = 0.0
    # Musket: point on the barrel axis at grip height, barrel direction, grip height, roll.
    grip: tuple = (-0.285, -0.10, 1.08)
    barrel: tuple = (0.0, 0.0, 1.0)
    grip_at: float = 1.08
    roll: float = -60
    carried: bool = False
    right: Arm = Arm((-0.285, 0.05, 1.17), (-0.305, -0.025, 1.095), "grip")
    left: Arm = Arm((0.27, 0.02, 1.17), (0.29, -0.04, 0.93), "open", (-1, 0, 0), 0.35)
    cap_tilt: float = 0.0


MOODS = {
    "idle": Mood(),
    # Chin up, one brow cocked, a lopsided smirk, fist on hip, musket sloped over the shoulder.
    "smug": Mood(
        face=Face(
            brow_in=(-0.004, 0.007), brow_out=(-0.002, 0.009), brow_arch=0.004,
            lid_up=(0.10, 0.26), lid_lo=(-0.28, -0.32), gaze=(0.25, -0.10),
            mouth_w=0.027, corner=(-0.003, 0.013), tache_lift=(-0.006, 0.015), cheek=(0.0, 1.0),
        ),
        head=(-13, -7, 22), lean=(-5, -3, 6), stance=(0.15, 0.06, -0.10),
        grip=(-0.12, -0.24, 1.33), barrel=(-0.16, 0.22, 0.24), grip_at=0.30, roll=0, carried=True,
        right=Arm((-0.29, -0.10, 1.20), (-0.185, -0.225, 1.30), "grip"),
        left=Arm((0.40, 0.06, 1.24), (0.255, 0.0, 1.10), "fist", (-0.3, 1, 0)),
    ),
    # Eyes wide, mouth agape, recoiling and clutching the musket across his chest.
    "panicked": Mood(
        face=Face(
            brow_in=(0.013, 0.013), brow_out=(0.0, 0.0), brow_arch=0.001, brow_pinch=0.004,
            lid_up=(0.66, 0.66), lid_lo=(-0.62, -0.62), lid_tilt=-0.15, iris=0.85, gaze=(0.08, 0.04),
            mouth_w=0.022, corner=(-0.008, -0.008), gape=0.027, round_mouth=0.55, teeth=0.2,
            tache_lift=(-0.016, -0.016), flush=-0.6,
        ),
        head=(2, 6, 22), lean=(-12, 5, -8), stance=(0.19, 0.14, -0.12), crouch=0.07,
        grip=(-0.14, -0.27, 1.05), barrel=(0.82, -0.15, 0.55), grip_at=0.45, roll=0, carried=True,
        right=Arm((-0.31, -0.08, 1.20), (-0.20, -0.23, 1.10), "grip"),
        left=Arm((0.34, -0.10, 1.18), (0.21, -0.28, 1.21), "grip", hold=((0.172, -0.327, 1.259), (0.82, -0.15, 0.55))),
        cap_tilt=-6,
    ),
    # Scowl, set jaw, feet planted wide, hand on the sword hilt.
    "defiant": Mood(
        face=Face(
            brow_in=(-0.008, -0.008), brow_out=(0.005, 0.005), brow_arch=0.0, brow_pinch=0.005,
            lid_up=(0.16, 0.16), lid_lo=(-0.26, -0.26), lid_tilt=0.18, gaze=(0.0, 0.08),
            mouth_w=0.027, corner=(-0.009, -0.009), tache_lift=(-0.018, -0.018), flush=0.5,
        ),
        head=(4, 0, 20), lean=(3, 0, 0), stance=(0.22, 0.0, 0.0), crouch=0.03,
        grip=(-0.42, -0.12, 1.10), barrel=(-0.06, 0.0, 1.0), grip_at=1.10, roll=-60,
        right=Arm((-0.34, 0.03, 1.22), (-0.40, -0.045, 1.12), "grip"),
        left=Arm((0.38, 0.05, 1.23), (0.29, -0.10, 1.13), "grip", hold=((0.218, -0.133, 1.10), (-0.12, -0.55, 0.83))),
    ),
    # Shouting through bared teeth, fist shaken overhead, musket brandished.
    "mutinous": Mood(
        face=Face(
            brow_in=(-0.010, -0.010), brow_out=(0.008, 0.008), brow_arch=-0.001, brow_pinch=0.006,
            lid_up=(0.32, 0.32), lid_lo=(-0.30, -0.30), lid_tilt=0.25, iris=0.88, gaze=(-0.05, 0.0),
            mouth_w=0.029, corner=(-0.008, -0.007), gape=0.015, round_mouth=0.4, teeth=0.88,
            tache_lift=(-0.012, -0.010), flush=1.0, cheek=(0.8, 0.8),
        ),
        head=(-8, 4, 26), lean=(8, -3, -6), stance=(0.21, 0.12, -0.14), crouch=0.05,
        grip=(-0.40, -0.16, 1.16), barrel=(-0.22, -0.28, 0.93), grip_at=0.66, roll=-40, carried=True,
        right=Arm((-0.38, 0.03, 1.23), (-0.405, -0.09, 1.17), "grip"),
        left=Arm((0.46, 0.0, 1.45), (0.47, -0.06, 1.70), "fist", (-0.6, 0.8, 0), scale=1.25),
        cap_tilt=6,
    ),
}
