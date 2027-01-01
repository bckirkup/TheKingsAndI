"""The Classic Staunton set, cast as a Victorian chess club around 1850."""

from __future__ import annotations

import math

import bases
import grenadier as g
import kit
import wardrobe as w
from mathutils import Quaternion
from meshkit import TAU, V, lerp, profile, smooth
from wardrobe import hoop, lathe, rod

# Crinoline hem sits on the chip stack. Pose the gown from this ring up so
# a refuse lean cannot swing the hoop off the base.
_SKIRT_HEM = 0.02
_SKIRT_WAIST = 1.00


def _seat_skirt(obj, mood):
    """Crouch and lean the gown while the hem stays planted on the chips."""
    post = g.Posture(mood)
    q = post.lean.to_quaternion()
    crouch = float(mood.crouch)
    for v in obj.data.vertices:
        rest = v.co.copy()
        if rest.z <= _SKIRT_HEM + 0.04:
            v.co.z = max(rest.z, _SKIRT_HEM)
            continue
        k = smooth(0.12, _SKIRT_WAIST, rest.z)
        seated = V(rest.x, rest.y, rest.z - crouch * k)
        hip = V(0.0, 0.0, g.HIP.z - crouch * k)
        R = Quaternion().slerp(q, k)
        v.co = hip + R @ (seated - hip)
        if v.co.z < _SKIRT_HEM:
            v.co.z = _SKIRT_HEM
    obj.data.update()


def _side(pal, hair="#4a3424"):
    w.setup(pal, hair)
    pal.frock = w.cloth(pal, "#1c1c22", "Frock")
    pal.silk = pal.flat("Silk_Black", "#141416", 0.4)
    return pal


def _frock(b, pal, mat, vest, cravat, hem=0.55):
    fn = w.garment(b, mat, hem, 0.08, folds=0.01)
    w.suit_front(b, fn, mat, pal.linen, cravat, low=1.22, vest=vest)
    for s in (-1, 1):
        for k in range(3):
            w.stud(b, fn, s * 0.35, 1.20 - k * 0.07, pal.black, 0.011)
    return fn


def king(b, pal, mood_name="idle"):
    _side(pal, "#8a847c")
    at = (-0.33, -0.18, 0.98)
    mood = w.pose(w.hold((-0.31, 0.02, 1.18), (-0.33, -0.11, 1.0), at, (0, 0, 1)), w.HIP_L, head=(-6, 0, 16))

    def props(b, pal):
        x, y, z = at
        rod(b, "Cane", (x, y, 0), (x, y, z + 0.05), 0.014, pal.silk)
        b.ellipsoid("CaneKnob", (x, y, z + 0.08), 0.03, pal.gold)

    def body(b, pal):
        fn = _frock(b, pal, pal.frock, w.cloth(pal, "#6a1a24"), pal.silk)
        b.tube("WatchChain", [fn(-0.05, 1.27, 0.014), fn(0.08, 1.25, 0.016), fn(0.15, 1.29, 0.014)], 0.004, pal.gold, n=6, m=10)

    lk = w.look("crop", lambda b, pal: w.top_hat(b, pal.silk, pal.frock, 0.22, 1.08), skin="#c09078", chops=True, age=1.0, nose=1.2, brow=1.2, beard=0)
    w.figure(b, pal, mood, lk, bases.chips, body, pal.frock, lambda b, pal: w.legs(b, pal, mood, w.cloth(pal, "#6a6660")), props, cuff=pal.linen)


def queen(b, pal, mood_name="idle"):
    _side(pal, "#8a847c")
    silk = w.cloth(pal, "#4a2458", "PlumSilk")
    at, ax = (-0.30, -0.26, 1.30), (0.3, 0, 1)
    mood = w.pose(w.hold((-0.30, -0.06, 1.18), (-0.32, -0.19, 1.28), at, ax), w.hold((0.27, -0.04, 1.17), (0.20, -0.20, 1.12), (0.15, -0.26, 1.11), (-0.6, -0.2, 0.8)), head=(-8, 0, 16), stance=(0.1, 0, 0))

    def body(b, pal):
        w.garment(b, silk, 1.0, 0.0, 0.014)
        w.collar(b, pal.linen, 1.56, 0.064)
        b.ellipsoid("Brooch", g.torso(0, 1.47, 0.03), (0.025, 0.01, 0.03), pal.gold)

    def skirt(b, pal):
        start = len(b.objects)
        keys = [(0.02, 0.56), (0.2, 0.55), (0.5, 0.47), (0.8, 0.33), (1.0, 0.19), (1.12, 0.13)]
        w.turned(b, "Crinoline", keys, silk, n=160, m=60, mod=lambda a, z: 1 + 0.03 * math.sin(a * 20) * (1 - z))
        trim = w.cloth(pal, "#2e1638", "Flounce")
        for z in (0.12, 0.38, 0.62):
            def fl(u, v, z=z):
                a = u * TAU
                zz = lerp(z - 0.08, z + 0.05, v)
                r = profile(keys, zz)[0] * (1 + 0.03 * math.sin(a * 20) * (1 - zz)) + lerp(0.035, 0.004, v) + 0.008 * (1 - v) * math.sin(a * 40)
                return V(r * math.cos(a), r * math.sin(a), zz)
            b.grid("Flounce", fl, 240, 6, trim, closed=True, solid=0.006)
        # The crinoline is built as legs, so the figure posture never
        # reaches it. Seat the hem on the chips and let the waist follow
        # the bodice crouch and lean.
        kit.since(b, start, lambda o: _seat_skirt(o, mood))

    def props(b, pal):
        M = kit.frame_along(at, ax, 20)
        P = lambda x, z: M @ V(x, 0, z)  # noqa: E731
        rod(b, "Lorgnette", P(0, -0.05), P(0, 0.16), 0.008, pal.gold)
        n = M.to_3x3() @ V(0, 1, 0)
        for x in (0.03, 0.1):
            hoop(b, "LorgnetteRim", P(x, 0.18), 0.03, 0.006, pal.gold, n, 20)
        f, d = V(0.15, -0.26, 1.11), V(-0.6, -0.2, 0.8).normalized()
        rod(b, "Fan", f - d * 0.07, f + d * 0.2, lambda t: lerp(0.016, 0.034, t), pal.paper)
        rod(b, "FanRivet", f - d * 0.08, f - d * 0.05, 0.018, pal.gold)

    def hat(b, pal):
        b.ellipsoid("LaceCap", (0, 0.05, 0.09), (0.085, 0.08, 0.045), pal.linen, n=32, m=12, deform=lambda q: 1 + 0.06 * math.sin(math.atan2(q.y, q.x) * 16))

    lk = w.woman("bun", hat, skin="#c89880", age=0.9, jaw=0.98, nose=1.0)
    w.figure(b, pal, mood, lk, bases.chips, body, silk, skirt, props, shape=w.slim, scale=1.5, cuff=pal.linen, bell=0.02)


def rook(b, pal, mood_name="idle"):
    _side(pal, "#7a746c")
    red = w.cloth(pal, "#9a1a1a", "Scarlet")
    mood = w.pose(w.HIP_R, w.HIP_L, head=(-6, 0, 16), stance=(0.18, 0, 0), brow_in=(-0.004, -0.004))

    def body(b, pal):
        fn = w.garment(b, red, 0.78, 0.05)
        w.collar(b, w.cloth(pal, "#1a2448"), 1.57, 0.074)
        for s in (-1, 1):
            for k in range(7):
                w.stud(b, fn, s * 0.3, 1.44 - k * 0.05, pal.gold, 0.012)
            kit.epaulette(b, pal, s, pal.gold)
        w.belt(b, fn, w.cloth(pal, "#c8a040"), 1.06, 0.06, pal.gold, 0.012)
        for i, c in enumerate(("#2a4a8a", "#c8a030", "#2e6a3a")):
            a = 0.5 + 0.2 * i
            w.patch(b, fn, "MedalRibbon", a - 0.07, a + 0.07, 1.36, 1.41, w.cloth(pal, c), 0.01, 2, 2)
            w.stud(b, fn, a, 1.335, pal.silver if i % 2 else pal.gold, 0.022, 0.016)
        p = fn(-0.65, 1.33, 0.012)
        kit.star(b, "Star", p, w.normal(fn, -0.65, 1.33), 0.045, pal.silver)

    lk = w.look("short", skin="#c08068", moustache=1.0, chops=True, age=1.0, jaw=1.15, brow=1.4, nose=1.2, beard=0)
    w.figure(b, pal, mood, lk, bases.chips, body, red, lambda b, pal: w.legs(b, pal, mood, w.cloth(pal, "#1a2448"), loose=1.1),
             shape=w.broad(1.1, 0.14), thick=1.12, cuff=pal.gold, scale=1.1)


def bishop(b, pal, mood_name="idle"):
    _side(pal, "#5a5048")
    mood = w.pose(w.REST_R, w.CARRY_L, head=(-5, 0, 16), stance=(0.12, 0, 0))

    def body(b, pal):
        fn = w.garment(b, pal.frock, 0.14, 0.1, folds=0.012)
        for k in range(14):
            w.stud(b, fn, 0, 1.45 - k * 0.07, pal.iron, 0.008)
        w.belt(b, fn, w.cloth(pal, "#3a2050"), 1.12, 0.08)
        b.grid("DogCollar", lambda u, v: w.neck(u * TAU, lerp(1.52, 1.56, v), 0.066), 40, 2, pal.linen, closed=True, solid=0.004)

    hat = lambda b, pal: kit.brimmed_hat(b, pal.felt, pal.silk, height=0.16, taper=0.95, brim=0.17, z0=0.058, round_top=0.25)  # noqa: E731
    lk = w.look("crop", hat, skin="#c09880", age=0.6, jaw=0.94, nose=1.2, beard=0)
    w.figure(b, pal, mood, lk, bases.chips, body, pal.frock, lambda b, pal: w.legs(b, pal, mood, pal.frock),
             lambda b, pal: w.book(b, pal, w.CARRY_L, pal.black, pal.gold, (0.14, 0.2, 0.04)))


def knight(b, pal, mood_name="idle"):
    _side(pal, "#a07a40")
    pink = w.cloth(pal, "#b0202a", "HuntingPink")
    at, ax = (-0.36, -0.26, 1.22), (-0.3, -0.2, 1)
    mood = w.pose(w.hold((-0.33, -0.02, 1.18), (-0.37, -0.19, 1.21), at, ax), w.HIP_L, head=(-6, 4, 20), stance=(0.15, -0.1, 0.06), corner=(0.0, 0.006))

    def body(b, pal):
        fn = _frock(b, pal, pink, w.cloth(pal, "#c8b070"), pal.linen, 0.62)
        b.ellipsoid("Stock", (0, -0.08, 1.50), (0.035, 0.022, 0.05), pal.linen)
        for s in (-1, 1):
            for k in range(3):
                w.stud(b, fn, s * 0.35, 1.20 - k * 0.07, pal.gold, 0.013, 0.01)

    def props(b, pal):
        a, d = V(at), V(ax).normalized()
        rod(b, "Crop", a - d * 0.1, a + d * 0.6, lambda t: lerp(0.014, 0.007, t), pal.brown)
        b.box("Keeper", a + d * 0.62, (0.04, 0.006, 0.07), pal.brown, 0.002)

    def hat(b, pal):
        w.top_hat(b, pal.silk, pal.frock, 0.17, 1.05)

    lk = w.look("crop", hat, skin="#c89880", moustache=0.5, beard=0)
    w.figure(b, pal, mood, lk, bases.chips, body, pink, lambda b, pal: w.legs(b, pal, mood, pal.linen, boot=pal.black, boot_top=0.5, loose=0.95), props, gloves=pal.glove)


def pawn(b, pal, mood_name="idle"):
    _side(pal, "#c8c4bc")
    livery = w.cloth(pal, "#24402e", "Livery")
    mood = w.pose(w.REST_R, w.TRAY_L, stance=(0.11, 0, 0))

    def body(b, pal):
        keep = (pal.blue, pal.red, pal.straw, pal.stock)
        pal.blue, pal.red, pal.straw, pal.stock = livery, pal.gold, w.cloth(pal, "#b89a50"), pal.linen
        g._body(b, pal)
        kit.drop(b, "ShoulderStrap", "Turnback")
        pal.blue, pal.red, pal.straw, pal.stock = keep

    def props(b, pal):
        c, _ = w.held(w.TRAY_L, 0.03)
        lathe(b, "Tray", [(0, 0.2), (0.01, 0.22), (0.025, 0.23)], pal.silver, c, 64, 1)
        lathe(b, "Decanter", [(0.025, 0.05), (0.12, 0.06), (0.17, 0.02), (0.24, 0.018)], pal.flat("Claret", "#5a0a18", 0.1), c + V(0.05, 0.05, 0), 32, 2)
        b.ellipsoid("Stopper", c + V(0.05, 0.05, 0.28), 0.025, pal.silver)
        lathe(b, "Glass", [(0.025, 0.03), (0.03, 0.006), (0.09, 0.006), (0.12, 0.035), (0.17, 0.035)], pal.flat("Crystal", "#c8d0d4", 0.05, 0.5), c + V(-0.08, -0.06, 0), 24, 1)

    lk = w.look("rolls", skin="#c09078", beard=0, jaw=0.97)
    w.figure(b, pal, mood, lk, bases.chips, body, livery, lambda b, pal: w.legs(b, pal, mood, w.cloth(pal, "#b89a50"), boot=pal.linen, shoe=pal.black, boot_top=0.52, loose=0.92),
             props, gloves=pal.linen, cuff=pal.gold)


CAST = {"king": king, "queen": queen, "rook": rook, "bishop": bishop, "knight": knight, "pawn": pawn}
