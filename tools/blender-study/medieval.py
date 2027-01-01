"""The Medieval set, around the mid-1300s."""

from __future__ import annotations

import math

from mathutils import Matrix

import bases
import grenadier as g
import kit
import wardrobe as w
from hessian import _head, _mount
from horse import SADDLE, barrel, build_horse
from meshkit import TAU, V, facing, frame, lerp, profile, smooth
from moods import Arm
from wardrobe import hoop, rod


def _side(pal, hair="#4a3020"):
    w.setup(pal, hair)
    pal.royal = w.cloth(pal, "#7a1420", "Royal")
    pal.azure = w.cloth(pal, "#1e3a78", "Azure")
    pal.mail = w.textured(pal, "Mail", "#3a3a3c", "#a0a0a0", 0.4, 110, 1.0, "mail")
    pal.plate = pal.metal("Plate", "#b4b6b8", 0.3)
    pal.gilt = pal.flat("Gilt", "#c89a3a", 0.45, 0.8)
    pal.gem = pal.flat("Ruby", "#a01020", 0.15)
    pal.ermine = w.cloth(pal, "#dcd6c8", "Ermine")
    return pal


def _mantle(b, fn, mat, spots=None, low=1.30):
    """Shoulder cape."""
    def p(u, v, off=0.0):
        a = u * TAU
        z = lerp(1.53, low - 0.04 * abs(math.cos(a)), v)
        return g.torso(a, z, 0.03 + 0.05 * v * abs(math.sin(a)) + 0.02 * v + off)
    b.grid("Mantle", p, 96, 16, mat, closed=True, solid=0.01, flip=True)
    if spots is not None:
        for i in range(40):
            u, v = (i * 0.381) % 1, 0.35 + 0.6 * ((i * 0.618) % 1)
            b.ellipsoid("ErmineSpot", p(u, v, 0.002), (0.008, 0.008, 0.016), spots, n=8, m=6)


def _longsword(b, pal, grip, axis, length=0.9):
    grip, axis = V(grip), V(axis).normalized()
    R = frame((0.88, 0.47, 0), axis)
    X = R @ V(1, 0, 0)
    rod(b, "Grip", grip - axis * 0.12, grip + axis * 0.1, 0.018, pal.brown)
    b.ellipsoid("Pommel", grip - axis * 0.14, 0.032, pal.gold)
    rod(b, "Quillon", grip + axis * 0.11 - X * 0.13, grip + axis * 0.11 + X * 0.13, 0.013, pal.gold)
    b.tube("Blade", [grip + axis * 0.11, grip + axis * (0.11 + length)], lambda t: (lerp(0.03, 0.004, t ** 2), 0.007), pal.plate, n=8, m=10, up=R @ V(0, 1, 0))


def _shield(b, name, c, R, wd, ht, field, charge, heater=True):
    c = V(c)

    def p(u, v, off=0.0):
        t = 2 * u - 1
        k = (1 - max(0, (v - 0.35) / 0.65) ** 2 * 0.97) if heater else 1.0
        return c + R @ V(t * wd / 2 * k, 0.05 * t * t - off, ht / 2 - ht * v)
    b.grid(name, p, 16, 20, field, solid=0.025, flip=True)
    edge = [p(i / 8, 0) for i in range(9)] + [p(1, i / 10) for i in range(1, 11)] + [p(i / 8, 1) for i in range(7, -1, -1)] + [p(0, i / 10) for i in range(9, -1, -1)]
    b.tube(name + "Rim", edge, 0.012, charge, n=6, m=80)
    b.grid(name + "Pale", lambda u, v: p(lerp(0.42, 0.58, u), lerp(0.02, 0.95, v), 0.006), 2, 16, charge, flip=True)
    b.grid(name + "Fess", lambda u, v: p(lerp(0.02, 0.98, u), lerp(0.28, 0.4, v), 0.008), 16, 2, charge, flip=True)


def _trim(b, fn, z0, z1, mat):
    b.grid("Hem", lambda u, v: fn(u * TAU, lerp(z0, z1, v), 0.012), 200, 2, mat, closed=True)


def king(b, pal, mood_name="idle"):
    _side(pal, "#5a4030")
    grip = V(0, -0.30, 1.08)
    mood = w.pose(w.hold((-0.30, -0.10, 1.20), (-0.07, -0.29, 1.13), grip + V(0, 0, 0.05), (0, 0, -1)),
                  w.hold((0.30, -0.10, 1.16), (0.07, -0.29, 1.04), grip - V(0, 0, 0.04), (0, 0, -1)),
                  head=(-5, 0, 14), stance=(0.16, 0, 0))

    def body(b, pal):
        fn = w.garment(b, pal.royal, 0.25, 0.12, folds=0.014)
        w.patch(b, fn, "Orphrey", -0.12, 0.12, 0.26, 1.5, pal.gilt, 0.012, 6, 40)
        w.belt(b, fn, pal.gilt, 1.04, 0.05, pal.gem, 0.016)
        _trim(b, fn, 0.26, 0.32, pal.gilt)
        w.cloak(b, pal, mood, w.cloth(pal, "#3a1a50", "Purple"), pal.gold, 0.08, False)
        _mantle(b, fn, pal.ermine, pal.black)

    def props(b, pal):
        _longsword(b, pal, grip - V(0, 0, 0.02), (0, 0, -1), 0.93)

    hat = lambda b, pal: w.crown(b, pal, pal.gold, pal.gem, 8, 0.045, 0.08, pal.royal)  # noqa: E731
    lk = w.look("loose", hat, skin="#b8846a", moustache=0.7, whiskers=0.05, age=0.7, brow=1.2)
    w.figure(b, pal, mood, lk, bases.stone, body, pal.royal, lambda b, pal: w.legs(b, pal, mood, pal.royal, pal.brown), props, cuff=pal.gold, scale=1.15)


def queen(b, pal, mood_name="idle"):
    _side(pal, "#7a4a20")
    gown = w.cloth(pal, "#1e5a48", "Gown")
    at, ax = (-0.30, -0.28, 1.22), (-0.2, -0.1, 1)
    mood = w.pose(w.hold((-0.28, -0.04, 1.17), (-0.31, -0.21, 1.21), at, ax),
                  Arm((0.25, -0.04, 1.16), (0.12, -0.20, 1.10), "open", (0, 1, 0), 0.3), stance=(0.1, 0, 0))

    def body(b, pal):
        fn = w.garment(b, gown, 0.01, 0.26, folds=0.02, count=14)
        w.belt(b, fn, pal.gold, 1.12, 0.035, pal.gem)
        w.patch(b, fn, "GirdleEnd", -0.06, 0.06, 0.45, 1.12, pal.gilt, 0.014, 4, 20)
        _trim(b, fn, 1.47, 1.50, pal.gilt)
        _trim(b, fn, 0.02, 0.08, pal.gilt)
        w.cloak(b, pal, mood, pal.royal, pal.gold, 0.05, False)

    def props(b, pal):
        w.scroll(b, pal, at, ax, 0.34, 0.026, pal.royal)
        b.ellipsoid("Wax", V(at) + V(ax).normalized() * 0.13 + V(0.01, -0.03, 0), (0.02, 0.02, 0.008), pal.gem, rot=facing((0.3, -1, 0)))

    def hat(b, pal):
        w.crown(b, pal, pal.gold, pal.gem, 6, 0.022, 0.045)

    lk = w.woman("long", hat, skin="#c89880")
    w.figure(b, pal, mood, lk, bases.stone, body, gown, None, props, shape=w.slim, cuff=pal.gold, bell=0.03, scale=1.25)


def rook(b, pal, mood_name="idle"):
    _side(pal, "#2a1c14")
    mood = w.pose(w.CUP_R, Arm((0.36, 0.04, 1.24), (0.46, 0.0, 1.30), "open", (0, 0, -1), 0.3), stance=(0.19, 0, 0), brow_in=(-0.003, -0.003))

    def body(b, pal):
        w.garment(b, pal.mail, 0.55, 0.06, 0.012, name="Hauberk")
        fn = w.garment(b, pal.azure, 0.62, 0.07, 0.026, name="Surcoat")
        w.patch(b, fn, "ChargeV", -0.12, 0.12, 0.7, 1.45, pal.gold, 0.006, 4, 30)
        w.patch(b, fn, "ChargeH", -0.8, 0.8, 1.28, 1.34, pal.gold, 0.008, 16, 2)
        w.belt(b, fn, pal.brown, 1.06, 0.06, pal.iron, 0.014)
        w.collar(b, pal.mail, 1.57, 0.075)

    def props(b, pal):
        _shield(b, "Pavise", (0.58, 0.0, 0.64), Matrix.Rotation(0.3, 3, "Z"), 0.52, 1.26, pal.azure, pal.gilt, False)
        c = V(w.CUP) - V(0, 0, 0.1)
        hoop(b, "KeyRing", c, 0.08, 0.01, pal.iron, (0.4, -1, 0))
        for i in range(4):
            top = c + V(-0.06 + 0.04 * i, -0.02 + 0.015 * i, -0.06)
            end = top + V((i - 1.5) * 0.03, 0, -0.2 - 0.03 * (i % 2))
            rod(b, "Key", top, end, 0.009, pal.iron, 8)
            hoop(b, "KeyBow", top, 0.022, 0.006, pal.iron, (0.4, -1, 0), 12)
            b.box("KeyBit", end + V(0.02, 0, 0.02), (0.04, 0.01, 0.04), pal.iron, 0.002)

    def hat(b, pal):
        w.coif(b, pal.mail)
        w.dome(b, pal.plate, 0.045, 0.13, 1.12, "Skullcap")

    lk = w.look("crop", hat, skin="#a87258", moustache=0.7, whiskers=0.03, jaw=1.12, brow=1.3, age=0.4)
    w.figure(b, pal, mood, lk, bases.stone, body, pal.mail, lambda b, pal: w.legs(b, pal, mood, pal.mail, pal.brown, 0.92), props,
             shape=w.broad(1.1, 0.06), offset=(-0.22, 0.08, 0), scale=1.6, gloves=pal.brown, thick=1.12)


def bishop(b, pal, mood_name="idle"):
    _side(pal, "#9a958a")
    cope = w.cloth(pal, "#8a6a20", "Cope")
    mood = w.pose(w.STAFF_R, w.CARRY_L, stance=(0.12, 0, 0))

    def body(b, pal):
        w.garment(b, pal.linen, 0.06, 0.12, folds=0.014, name="Alb")
        op = lambda z: lerp(0.55, 0.15, smooth(0.2, 1.45, z))  # noqa: E731
        fn = w.garment(b, cope, 0.12, 0.2, 0.04, op, 0.016, name="Cope")
        for s in (-1, 1):
            w.patch(b, fn, "Orphrey", op, lambda z: op(z) + 0.22, 0.12, 1.52, pal.royal, 0.008, 4, 50, s)
        w.stud(b, fn, 0.15, 1.42, pal.gold, 0.035, 0.02)
        b.box("Morse", g.torso(0, 1.42, 0.06), (0.1, 0.02, 0.04), pal.gold, 0.005)
        w.collar(b, pal.linen, 1.56)

    def props(b, pal):
        x, y, _ = w.STAFF
        rod(b, "Crozier", (x, y, 0), (x, y, 1.95), 0.016, pal.gold)
        b.ellipsoid("Knop", (x, y, 1.85), 0.035, pal.gold)
        d = V(-0.9, 0.45, 0).normalized()
        c = V(x, y, 1.95) + d * 0.1
        pts = [c - d * (0.1 * (1 - 0.6 * t)) * math.cos(t * 7.5) + V(0, 0, 0.1 * (1 - 0.6 * t) * math.sin(t * 7.5)) for t in (i / 30 for i in range(31))]
        b.tube("Crook", pts, lambda t: lerp(0.016, 0.01, t), pal.gold, n=10, m=60, up=d.cross(V(0, 0, 1)))
        w.book(b, pal, w.CARRY_L, pal.royal, pal.gold)

    def hat(b, pal):
        def p(a, v, lift=0.0):
            half = 0.1 * (1 - 0.95 * max(0, v - 0.35) / 0.65) + lift
            depth = 0.122 * (1 - 0.85 * v ** 1.5) + lift
            sn, cs = math.sin(a), math.cos(a)
            # Squarer towards the top, so the two leaves meet at a ridge.
            e = lerp(1.0, 0.6, v)
            return V(half * math.copysign(abs(sn) ** e, sn), 0.004 - depth * math.copysign(abs(cs) ** e, cs), 0.045 + 0.3 * v)
        b.grid("Mitre", lambda u, v: p(u * TAU, v), 64, 30, pal.ermine, closed=True, cap1=True)
        b.grid("MitreH", lambda u, v: p(u * TAU, v * 0.12, 0.003), 64, 4, pal.gilt, closed=True)
        for a0 in (0, math.pi):
            b.grid("MitreV", lambda u, v, a0=a0: p(a0 + lerp(-0.16, 0.16, u), v * 0.95, 0.004), 4, 30, pal.gilt)
        for s in (-1, 1):
            b.tube("Lappet", [(s * 0.04, 0.1, 0.05), (s * 0.05, 0.13, -0.08), (s * 0.06, 0.15, -0.22)], (0.02, 0.004), pal.ermine, n=8, m=10)
        w.cross(b, p(0, 0.42, 0.012), 0.07, pal.royal, Matrix.Rotation(-0.25, 3, "X"))

    lk = w.look("crop", hat, skin="#b8846c", age=1.0, beard=0.1, nose=1.15)
    w.figure(b, pal, mood, lk, bases.stone, body, pal.linen, None, props, scale=1.15)


def knight(b, pal, mood_name="idle"):
    _side(pal)
    coat = pal.leather("Horse_Black", "#2a2420", 0.6)
    mane = pal.hairmat("Mane", "#100c0a", "#2a2420")
    b.group("Base")
    bases.stone(b, pal, 1.6)
    first = len(b.objects)
    b.group("Horse")
    bit = build_horse(b, pal, coat, mane, pal.royal, pal.gold, lift=1.0)
    kit.drop(b, "Valise", "Shabraque")

    # Caparison hanging to the knees.
    def cap(u, v, off=0.0):
        a = lerp(-2.6, 2.6, u)
        y = lerp(-0.70, 0.76, v)
        side = min(abs(a), 1.5)
        p = barrel(math.copysign(side, a), y, 0.05 + off)
        if abs(a) > 1.5:
            t = (abs(a) - 1.5) / 1.1
            p.z -= 0.6 * t
            p.x += math.copysign(0.08 * t + 0.02 * t * math.sin(y * 30), a)
        return p
    b.grid("Caparison", cap, 60, 60, pal.royal, solid=0.01)
    for s in (0, 1):
        b.grid("CapTrim", lambda u, v, s=s: cap(lerp(0.0, 0.05, u) if not s else lerp(0.95, 1, u), v, 0.008), 2, 60, pal.gold)
    for s in (-1, 1):
        w.cross(b, (s * 0.39, 0.35, 0.95), 0.36, pal.gold, Matrix.Rotation(math.pi / 2, 3, "Z"), 0.03)

    T = Matrix.Translation(SADDLE - V(0, 0, 0.93))
    grip, axis = (-0.36, -0.30, 1.36), (-0.2, -0.1, 1.0)
    mood = w.pose(w.hold((-0.40, -0.08, 1.28), (-0.38, -0.23, 1.35), grip, axis),
                  Arm((0.27, -0.08, 1.18), (0.10, -0.30, 1.14), "fist", (-1, 0, -0.3)), head=(-2, 0, 40))
    start = len(b.objects)
    b.group("Rider")
    fn = w.garment(b, pal.royal, 0.88, 0.05, 0.03)
    w.patch(b, fn, "ChargeV", -0.12, 0.12, 0.9, 1.45, pal.gold, 0.006, 4, 20)
    w.patch(b, fn, "ChargeH", -0.8, 0.8, 1.28, 1.34, pal.gold, 0.008, 16, 2)
    w.belt(b, fn, pal.brown, 1.06, 0.05, pal.gold, 0.014)
    w.arms(b, pal, mood, pal.mail, gloves=pal.plate)
    for s in (-1, 1):
        b.ellipsoid("Pauldron", (s * 0.23, 0.01, 1.44), (0.09, 0.09, 0.07), pal.plate)
    _longsword(b, pal, grip, axis, 0.85)
    _shield(b, "Shield", (0.36, -0.12, 1.18), Matrix.Rotation(1.2, 3, "Z"), 0.5, 0.62, pal.royal, pal.gilt)
    kit.since(b, start, g.Posture(mood).warp)
    kit.transform(b, start, T)
    pal.straw, keep = pal.mail, pal.black
    pal.black = pal.plate
    M = _mount(b, pal, first, T, bit)
    pal.black = keep

    def hat(b, pal):
        w.coif(b, pal.mail)
        w.dome(b, pal.plate, 0.04, 0.17, 1.12, "Bascinet", sq=1.3)
        # Visor swung up over the brow.
        def visor(a, v, lift=0.0):
            k = math.sin(math.pi * (a + 1.4) / 2.8)
            return w.oval(a, 1.2 - 0.25 * v, lerp(0.06, 0.06 + 0.1 * (0.3 + 0.7 * k), v), 0.012 + lift + 0.04 * k * math.sin(math.pi * v))
        b.grid("Visor", lambda u, v: visor(lerp(-1.4, 1.4, u), v), 24, 8, pal.plate, solid=0.006)
        b.grid("Sight", lambda u, v: visor(lerp(-0.7, 0.7, u), lerp(0.45, 0.55, v), 0.004), 16, 2, pal.dark)
        kit.feather(b, "Crest", (0, 0.0, 0.2), (0, 0.5, 1), 0.22, pal.royal, (0, 0.12, -0.08))

    lk = w.look("crop", hat, skin="#b8846a", moustache=0.6, beard=0.8)
    # Head follows the same crouch and lean as the rider. Mounted knights
    # otherwise leave the head at the rest height while the torso drops.
    _head(b, pal, mood, lk, M @ T @ g.Posture(mood).full)


def pawn(b, pal, mood_name="idle"):
    _side(pal, "#6a4a2a")
    jack = w.cloth(pal, "#9a8a68", "Jack")
    hood = w.cloth(pal, "#6a3a22", "Hood")
    hose = w.cloth(pal, "#4a4034", "Hose")
    mood = w.pose(w.STAFF_R, w.REST_L)

    def body(b, pal):
        fn = w.garment(b, jack, 0.66, 0.06, 0.03, folds=0.006)
        # Quilting.
        seam = w.cloth(pal, "#7a6c50", "Seam")
        for i in range(18):
            a = i / 18 * TAU
            w.patch(b, fn, "Quilt", a, a + 0.025, 0.67, 1.36, seam, 0.003, 1, 30, solid=0)
        w.belt(b, fn, pal.brown, 1.08, 0.045, pal.iron)
        _mantle(b, fn, hood, low=1.38)

    def props(b, pal):
        x, y, _ = w.STAFF
        rod(b, "Spear", (x, y, 0), (x, y, 2.0), 0.017, pal.wood)
        b.tube("SpearHead", [(x, y, 1.98), (x, y, 2.3)], lambda t: (profile([(0, 0.018), (0.3, 0.045), (1, 0.002)], t)[0], 0.01), pal.steel, n=8, m=12)

    def hat(b, pal):
        w.dome(b, pal.iron, 0.05, 0.12, 1.08, "Kettle")
        w.brim(b, pal.iron, 0.055, 0.08, 0.03, r=1.08)

    lk = w.look("short", hat, skin="#a87050", beard=1.0)
    w.figure(b, pal, mood, lk, bases.stone, body, jack, lambda b, pal: w.legs(b, pal, mood, hose, boot=pal.brown, boot_top=0.75, loose=0.9), props, thick=1.1)


CAST = {"king": king, "queen": queen, "rook": rook, "bishop": bishop, "knight": knight, "pawn": pawn}
