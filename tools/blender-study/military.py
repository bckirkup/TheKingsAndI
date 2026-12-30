"""The Military set: a generic WWII-era army with no national insignia."""

from __future__ import annotations

import math

from mathutils import Matrix

import bases
import grenadier as g
import kit
import wardrobe as w
from meshkit import TAU, V, facing, lerp, profile
from moods import Arm
from wardrobe import lathe, rod


def _side(pal, hair="#3a2616"):
    w.setup(pal, hair)
    pal.olive = w.cloth(pal, "#4e4a30", "Olive")
    pal.khaki = w.cloth(pal, "#8a7a56", "Khaki")
    pal.web = w.cloth(pal, "#7a7050", "Webbing")
    pal.paint = pal.leather("Paint_Olive", "#45482e", 0.6)
    pal.gun = pal.metal("Gunmetal", "#2e2e30", 0.4)
    pal.rubber = pal.flat("Rubber", "#161616", 0.8)
    return pal


def _tunic(b, pal, mat, hem=0.80, pockets=True, tie=True):
    fn = w.garment(b, mat, hem, 0.04)
    if tie:
        w.suit_front(b, fn, mat, pal.khaki, pal.brown, low=1.34, width=0.36)
    else:
        w.collar(b, mat, 1.56, 0.072, 0.3)
    for k in range(4):
        w.stud(b, fn, 0.0, 1.30 - k * 0.1, pal.brass_dark)
    if pockets:
        for s in (-1, 1):
            w.pocket(b, fn, s * 0.62, 1.36, mat, 0.2, 0.12, button=pal.brass_dark)
            if hem < 0.9:
                w.pocket(b, fn, s * 0.62, 1.02, mat, 0.26, 0.14, button=pal.brass_dark)
    return fn


def _rifle(b, pal, at, axis=(0, 0, 1), grip=0.75, length=1.1):
    M = kit.frame_along(at, axis, -60) @ Matrix.Translation((0, 0, -grip))
    P = lambda y, z: M @ V(0, y, z)  # noqa: E731
    keys = [(0, 0.022, 0.06), (0.25, 0.02, 0.03), (0.35, 0.024, 0.035), (1, 0.02, 0.022)]
    b.tube("Stock", [P(0.05, 0), P(0.02, 0.28), P(0.01, 0.4), P(0.005, length - 0.15)], lambda t: profile(keys, t), pal.wood, n=12, m=30, up=M.to_3x3() @ V(0, 1, 0))
    rod(b, "Barrel", P(-0.02, 0.38), P(-0.02, length), 0.012, pal.gun)
    rod(b, "Receiver", P(-0.02, 0.36), P(-0.02, 0.55), 0.02, pal.gun)


def king(b, pal, mood_name="idle"):
    _side(pal, "#8a857c")
    dress = w.cloth(pal, "#5a5034", "Dress")
    mood = w.pose(w.hold((-0.30, 0.0, 1.18), (-0.30, -0.16, 1.08), (-0.29, -0.23, 1.08), (0.1, -0.3, 1)), w.HIP_L,
                  head=(-6, 0, 16), stance=(0.16, 0.02, -0.05), brow_in=(-0.002, -0.002))

    def body(b, pal):
        fn = _tunic(b, pal, dress)
        w.belt(b, fn, pal.brown, buckle=pal.brass, off=0.016)
        w.strap(b, pal.brown, 0.014, mirror=True, off=0.022)
        for i, c in enumerate(("#a02020", "#2a4a8a", "#c8a030", "#2e6a3a", "#d8d0c0", "#6a2a6a")):
            a, z = 0.48 + 0.14 * (i % 3), 1.385 + 0.025 * (i // 3)
            w.patch(b, fn, "Ribbon", a, a + 0.13, z, z + 0.022, pal.flat("Ribbon", c, 0.6), 0.02, 2, 1)
        for s in (-1, 1):
            for k in range(3):
                kit.star(b, "RankStar", (s * (0.15 + 0.03 * k), 0.0, 1.505 - 0.012 * k), (s * 0.4, 0, 1), 0.016, pal.silver, 5)

    def props(b, pal):
        at, ax = V(-0.29, -0.23, 1.08), V(0.1, -0.3, 1).normalized()
        rod(b, "SwaggerStick", at - ax * 0.4, at + ax * 0.2, 0.014, pal.brown)
        rod(b, "StickCap", at + ax * 0.18, at + ax * 0.23, 0.017, pal.silver)

    hat = lambda b, pal: w.peaked_cap(b, pal, dress, pal.brown, pal.black, pal.gold, pal.gold)  # noqa: E731
    lk = w.look("short", hat, skin="#b8846a", moustache=0.5, age=0.9, jaw=1.08, brow=1.2)
    w.figure(b, pal, mood, lk, bases.shell_case, body, dress, lambda b, pal: w.legs(b, pal, mood, dress), props)


def _turret(b, pal):
    """A cast tank turret on a slice of hull, hatch at the origin."""
    paint = w.textured(pal, "Armour", "#3e4229", "#565a38", 0.65, 6, 0.2)
    paint.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value = 0.3
    start = len(b.objects)
    b.box("Hull", (0, 0, 0.14), (1.25, 1.15, 0.28), paint, 0.04)
    for s in (-1, 1):
        b.box("Track", (s * 0.66, 0, 0.12), (0.2, 1.1, 0.24), pal.gun, 0.05)
        for i in range(11):
            b.box("Tread", (s * 0.765, -0.5 + i * 0.1, 0.12), (0.02, 0.04, 0.2), pal.iron, 0.004)
    t0 = len(b.objects)
    lathe(b, "Turret", [(0.28, 0.5), (0.34, 0.56), (0.55, 0.56), (0.80, 0.48), (0.86, 0.40)], paint, (0, 0.05, 0), n=12, m=1, smooth_shade=False)
    kit.transform(b, t0, Matrix.Diagonal((1, 1.2, 1, 1)))
    lathe(b, "Cupola", [(0.84, 0.28), (0.95, 0.28), (0.96, 0.26)], paint, m=1)
    lathe(b, "HatchHole", [(0.95, 0.23), (0.962, 0.23)], pal.dark, m=1)
    rod(b, "HatchLid", (0, 0.30, 1.18), (0, 0.34, 1.18), 0.24, paint, 40)
    b.box("Mantlet", (0, -0.62, 0.58), (0.5, 0.18, 0.3), paint, 0.04)
    rod(b, "Gun", (0, -0.65, 0.58), (0, -1.35, 0.63), lambda t: lerp(0.075, 0.05, t), paint, 20)
    rod(b, "Muzzle", (0, -1.30, 0.627), (0, -1.45, 0.637), 0.075, paint, 20)
    b.ellipsoid("Bore", (0, -1.452, 0.637), (0.045, 0.045, 0.005), pal.dark, rot=facing((0, -1, 0.06)))
    b.box("Stowage", (0, 0.78, 0.58), (0.6, 0.2, 0.22), paint, 0.02)
    for s in (-1, 1):
        b.box("Mark", (s * 0.545, 0.05, 0.5), (0.02, 0.5, 0.08), pal.linen, 0)
    rod(b, "Antenna", (-0.3, 0.4, 0.84), (-0.32, 0.45, 1.9), 0.008, pal.gun, 6)
    w.place(b, start, (0, 0, 0), -40, 0.85)


def queen(b, pal, mood_name="idle"):
    _side(pal, "#2a1c14")
    jacket = w.cloth(pal, "#7a6a48", "TankerJacket")
    leather = pal.leather("TankerHelmet", "#4a2c18", 0.5)
    mood = w.pose(Arm((-0.36, -0.12, 1.36), (-0.22, -0.30, 1.30), "fist", (0, 0, -1)),
                  Arm((0.42, -0.06, 1.40), (0.46, -0.14, 1.64), "fist", (-0.3, -1, 0)), head=(-2, 0, 20))

    def body(b, pal):
        fn = w.garment(b, jacket, 1.0, 0.0)
        w.collar(b, pal.olive, 1.56, 0.072, 0.3)
        w.patch(b, fn, "Zip", -0.03, 0.03, 1.0, 1.52, pal.gun, 0.006, 1, 20)
        w.pocket(b, fn, 0.6, 1.38, jacket, 0.2, 0.12)
        # Binoculars.
        for s in (-1, 1):
            rod(b, "Bino", (s * 0.04, -0.2, 1.24), (s * 0.04, -0.2, 1.36), 0.03, pal.gun)
            b.tube("BinoStrap", [(s * 0.06, -0.19, 1.34), g.torso(s * 0.4, 1.45, 0.03), w.neck(s * 1.2, 1.55, 0.075)], 0.006, pal.black, n=6, m=10)

    def hat(b, pal):
        w.dome(b, leather, 0.035, 0.13, 1.08, "TankHelm")
        for a in (-0.6, 0, 0.6):
            pts = [w.oval(a if t < 0.5 else math.pi - a, 1.1 * math.cos((1 - abs(2 * t - 1)) * 1.5), 0.04 + 0.135 * math.sin((1 - abs(2 * t - 1)) * 1.5), 0.008) for t in (0.1, 0.3, 0.5, 0.7, 0.9)]
            b.tube("HelmRib", pts, 0.012, leather, n=8, m=20, up=(1, 0, 0))
        for s in (-1, 1):
            b.ellipsoid("EarCup", (s * 0.09, 0.01, -0.015), (0.03, 0.05, 0.06), leather)
            c = w.oval(s * 0.38, 1.08, 0.085, 0.015)
            n = V(s * 0.35, -1, 0.35).normalized()
            rod(b, "Goggle", c, c + n * 0.02, 0.026, pal.gun, 20)
            b.ellipsoid("Lens", c + n * 0.021, (0.02, 0.02, 0.004), pal.steel, rot=facing(n))
        w.ring(b, "GoggleStrap", pal.black, 0.075, 0.09, 1.07, 1.05, 0.004)

    lk = w.look("crop", hat, skin="#a87258", beard=0.8, jaw=1.05)
    w.figure(b, pal, mood, lk, bases.shell_case, body, jacket, ground=_turret, offset=(0, 0, 0.82 - 1.22), scale=1.9, gloves=pal.brown, thick=1.1)


def rook(b, pal, mood_name="idle"):
    _side(pal)
    shell = V(-0.14, -0.32, 1.12)
    ax = V(0.6, -0.1, 0.8).normalized()
    other = shell + ax * 0.26
    mood = w.pose(w.hold((-0.33, -0.08, 1.16), (-0.21, -0.29, 1.13), shell, ax),
                  w.hold((0.33, -0.10, 1.20), (0.09, -0.33, 1.31), other, ax), stance=(0.18, 0.02, -0.02))

    def round_(b, at, ax, k=1.0):
        at, ax = V(at), V(ax).normalized()
        rod(b, "Casing", at - ax * 0.2 * k, at + ax * 0.22 * k, 0.045 * k, pal.brass, 20)
        rod(b, "CasingRim", at - ax * 0.21 * k, at - ax * 0.19 * k, 0.052 * k, pal.brass, 20)
        b.tube("Shell", [at + ax * 0.22 * k, at + ax * 0.45 * k], lambda t: 0.043 * k * (1 - 0.8 * max(0, t - 0.4) ** 1.5 / 0.46), pal.paint, n=20, m=10)

    def body(b, pal):
        fn = _tunic(b, pal, pal.olive, tie=False)
        w.belt(b, fn, pal.web, buckle=pal.gun, off=0.016)
        w.braces(b, fn, pal.web, 0.75, 0.08, off=0.018)

    def ground(b, pal):
        crate = w.textured(pal, "Crate", "#4a4630", "#5e5a3e", 0.8, 8, 0.3)
        start = len(b.objects)
        for i, (x, z, t) in enumerate(((0, 0.13, 0), (0.02, 0.39, 8))):
            R = Matrix.Rotation(math.radians(t), 3, "Z")
            c = V(x, 0, z)
            b.box("Crate", c, (0.6, 0.34, 0.26), crate, 0.01, R)
            for s in (-1, 1):
                b.box("Batten", c + R @ V(s * 0.22, 0, 0), (0.05, 0.36, 0.27), crate, 0.005, R)
            b.box("Stencil", c + R @ V(0, -0.172, 0.02), (0.24, 0.004, 0.05), pal.flat("Stencil", "#c8a840", 0.8), 0, R)
        for i in range(3):
            round_(b, (-0.2 + i * 0.13, -0.28, 0.21), (0, 0, 1))
        w.place(b, start, (0.28, -0.05, 0), 20, 0.9)

    hat = lambda b, pal: w.helmet(b, pal.paint, pal.web)  # noqa: E731
    lk = w.look("crop", hat, skin="#8a5a40", beard=1.0, jaw=1.12, brow=1.2, nose=1.1)
    w.figure(b, pal, mood, lk, bases.shell_case, body, pal.olive, lambda b, pal: w.legs(b, pal, mood, pal.olive, boot=pal.brown, boot_top=0.78, baggy=0.15),
             lambda b, pal: round_(b, shell, ax, 1.0), ground, w.broad(1.08), (-0.24, 0.12, 0), 1.6)


def bishop(b, pal, mood_name="idle"):
    _side(pal, "#5a4030")
    stole = w.cloth(pal, "#4a2060", "Stole")
    mood = w.pose(w.RAISE_R, w.CARRY_L, stance=(0.12, 0.02, -0.03))

    def body(b, pal):
        fn = _tunic(b, pal, pal.olive, tie=False)
        w.patch(b, fn, "Clerical", -0.35, 0.35, 1.44, 1.53, pal.black, 0.006)
        b.grid("DogCollar", lambda u, v: w.neck(u * TAU, lerp(1.52, 1.565, v), 0.066), 40, 2, pal.black, closed=True, solid=0.004)
        b.box("Tab", (0, -0.062, 1.55), (0.025, 0.008, 0.018), pal.linen, 0.001)
        for s in (-1, 1):
            w.patch(b, fn, "Stole", lambda z: 0.22 + 0.3 * max(0, z - 1.3) * 2, lambda z: 0.52 + 0.3 * max(0, z - 1.3) * 2, 0.84, 1.50, stole, 0.022, 4, 30, s)
            w.cross(b, fn(s * 0.37, 0.95, 0.03), 0.07, pal.gold, Matrix.Rotation(s * 0.37, 3, "Z"), 0.006)
        w.cross(b, fn(0, 1.40, 0.02), 0.06, pal.silver)

    lk = w.look("short", skin="#c09078", age=0.6, beard=0.1)
    w.figure(b, pal, mood, lk, bases.shell_case, body, pal.olive, lambda b, pal: w.legs(b, pal, mood, pal.olive),
             lambda b, pal: w.book(b, pal, w.CARRY_L, pal.black, pal.gold, (0.13, 0.18, 0.04)))


def knight(b, pal, mood_name="idle"):
    _side(pal, "#6a4a2a")
    jump = w.cloth(pal, "#6e6444", "JumpSuit")
    chute = w.cloth(pal, "#b8b090", "Canopy")
    at, ax = V(-0.10, -0.28, 1.12), V(0.75, -0.2, 0.6).normalized()
    mood = w.pose(w.hold((-0.32, -0.06, 1.18), (-0.17, -0.25, 1.12), at, ax),
                  w.hold((0.34, -0.10, 1.18), (0.17, -0.32, 1.27), at + ax * 0.28, ax),
                  head=(0, 0, 18), stance=(0.18, 0.10, -0.10), lean=(6, 0, 0), crouch=0.04)

    def body(b, pal):
        fn = w.garment(b, jump, 0.84, 0.05)
        w.collar(b, jump, 1.56, 0.072, 0.3)
        for s in (-1, 1):
            w.pocket(b, fn, s * 0.6, 1.38, jump, 0.22, 0.13)
        w.braces(b, fn, pal.web, 0.55, 0.1, 0.9, 0.02)
        w.belt(b, fn, pal.web, 1.06, 0.05, pal.steel, 0.024)
        b.box("ChutePack", (0, 0.24, 1.25), (0.36, 0.18, 0.46), pal.web, 0.05)
        b.box("Reserve", fn(0, 1.02, 0.07), (0.28, 0.1, 0.16), pal.web, 0.04)

    def legs(b, pal):
        w.legs(b, pal, mood, jump, boot=pal.brown, boot_top=0.68, baggy=0.2)
        for s in (-1, 1):
            p = w.leg_path(mood, s)
            c = p[0].lerp(p[1], 0.6) + V(s * 0.08, 0, 0)
            b.box("CargoPocket", c, (0.05, 0.14, 0.18), jump, 0.015)

    def props(b, pal):
        M = kit.frame_along(at, ax)
        P = lambda x, y, z: M @ V(x, y, z)  # noqa: E731
        R = M.to_3x3()
        b.box("SmgBody", P(0, 0, 0.14), (0.05, 0.07, 0.42), pal.gun, 0.006, R)
        rod(b, "SmgBarrel", P(0, 0, 0.34), P(0, 0, 0.62), 0.018, pal.gun)
        b.box("SmgStock", P(0, 0.01, -0.16), (0.04, 0.08, 0.24), pal.wood, 0.01, R)
        b.box("SmgMag", P(0, 0.1, 0.16), (0.03, 0.16, 0.045), pal.gun, 0.004, R)

    def ground(b, pal):
        # An open canopy above and behind him, tilted back.
        gores = 16
        M = Matrix.Translation((0, 0.3, 1.98)) @ Matrix.Rotation(-0.3, 4, "X")

        def p(u, v):
            a = u * TAU
            e = v * 1.5
            gore = abs(math.sin(a * gores / 2))
            r = 0.66 * math.cos(e) ** 0.8 * (1 + 0.06 * gore * (1 - v))
            return M @ V(r * math.cos(a), r * math.sin(a), 0.5 * math.sin(e) + 0.04 * gore * (1 - v) ** 3)
        b.grid("Canopy", p, 128, 20, chute, closed=True, cap1=True, solid=0.01)
        for i in range(gores):
            b.tube("GoreSeam", [p(i / gores, t / 6) for t in range(6)], 0.005, pal.web, n=4, m=12)
            e = p(i / gores, 0)
            rod(b, "Shroud", e, (0.16 if e.x > 0 else -0.16, 0.0, 1.52), 0.003, pal.linen, 4)

    def hat(b, pal):
        p = w.helmet(b, pal.paint, pal.web, 0.012)
        for i in range(16):
            b.tube("Net", [p(i / 16 + 0.1 * t, 0.15 + 0.8 * t) + V(0, 0, 0.004) for t in (0, 0.25, 0.5, 0.75, 1)], 0.004, pal.web, n=4, m=12)
            b.tube("Net", [p(i / 16 - 0.1 * t, 0.15 + 0.8 * t) + V(0, 0, 0.004) for t in (0, 0.25, 0.5, 0.75, 1)], 0.004, pal.web, n=4, m=12)

    lk = w.look("crop", hat, skin="#b8846a", beard=0.6)
    w.figure(b, pal, mood, lk, bases.shell_case, body, jump, legs, props, ground, scale=1.3, thick=1.08)


def pawn(b, pal, mood_name="idle"):
    _side(pal)
    at = (-0.30, -0.12, 0.95)
    mood = w.pose(w.hold((-0.29, 0.04, 1.17), (-0.31, -0.05, 0.97), at, (0, 0, 1)), w.REST_L)

    def body(b, pal):
        fn = _tunic(b, pal, pal.olive, tie=False)
        w.belt(b, fn, pal.web, buckle=pal.gun, off=0.016)
        w.braces(b, fn, pal.web, 0.75, 0.08, off=0.018)
        for a in (-0.9, -0.45, 0.45, 0.9):
            b.box("Pouch", fn(a, 1.10, 0.04), (0.07, 0.04, 0.08), pal.web, 0.008, Matrix.Rotation(a, 3, "Z"))
        b.box("Pack", (0, 0.2, 1.28), (0.3, 0.14, 0.34), pal.web, 0.04)
        rod(b, "Bedroll", (-0.2, 0.22, 1.47), (0.2, 0.22, 1.47), 0.055, pal.khaki)
        b.ellipsoid("Canteen", fn(1.9, 1.0, 0.06), (0.05, 0.07, 0.09), pal.web)

    hat = lambda b, pal: w.helmet(b, pal.paint)  # noqa: E731
    lk = w.look("crop", hat, skin="#b07a5c", beard=0.5, jaw=0.98)
    w.figure(b, pal, mood, lk, bases.shell_case, body, pal.olive,
             lambda b, pal: w.legs(b, pal, mood, pal.olive, boot=pal.web, shoe=pal.brown, boot_top=0.72, baggy=0.12),
             lambda b, pal: _rifle(b, pal, at, grip=0.95, length=1.15))


CAST = {"king": king, "queen": queen, "rook": rook, "bishop": bishop, "knight": knight, "pawn": pawn}
