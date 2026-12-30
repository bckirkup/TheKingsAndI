"""The Corporate set."""

from __future__ import annotations

import math

from mathutils import Matrix

import bases
import kit
import wardrobe as w
from meshkit import TAU, V, facing, lerp, smooth, spline
from moods import Arm
from wardrobe import beam, hoop, lathe, rod


def _side(pal, hair="#2a1c14"):
    w.setup(pal, hair)
    pal.shirt = w.cloth(pal, "#dcdcdc", "Shirt")
    pal.alu = pal.metal("Aluminium", "#b8bcc0", 0.35)
    pal.screen = w.glow(pal, "#1e5aa8", 0.6)
    return pal


def _suit(b, pal, mat, tie, vest=None, hem=0.80):
    fn = w.garment(b, mat, hem, 0.035, folds=0.005)
    w.suit_front(b, fn, mat, pal.shirt, tie, vest=vest)
    for z in (1.20, 1.10):
        w.stud(b, fn, 0.04, z, pal.black, 0.011)
    for s in (-1, 1):
        w.patch(b, fn, "Flap", 0.45, 0.95, 0.98, 1.02, mat, 0.008, 6, 2, s)
    return fn


def _device(b, pal, arm, size=(0.2, 0.27)):
    c, R = w.held(arm, 0.035)
    b.box("Device", c, (*size, 0.014), pal.iron, 0.005, R)
    b.box("Screen", c + R @ V(0, 0, 0.008), (size[0] * 0.88, size[1] * 0.9, 0.002), pal.screen, 0, R)
    for i, h in enumerate((0.3, 0.45, 0.4, 0.65)):
        hh = h * size[1]
        b.box("Bar", c + R @ V((i - 1.5) * size[0] * 0.18, -size[1] * 0.35 + hh / 2, 0.01), (size[0] * 0.11, hh, 0.002), pal.shirt, 0, R)


def king(b, pal, mood_name="idle"):
    _side(pal, "#a8a49c")
    suit = w.cloth(pal, "#262a34", "Suit")
    mood = w.pose(w.HIP_R, w.HANDLE_L, head=(-6, 0, 14), stance=(0.16, 0, -0.03))

    def body(b, pal):
        fn = _suit(b, pal, suit, w.cloth(pal, "#8a1424"), vest=w.cloth(pal, "#3a3e4a"))
        w.patch(b, fn, "Square", 0.6, 0.85, 1.37, 1.40, pal.shirt, 0.01, 4, 2)

    def ground(b, pal):
        hide = pal.leather("ChairLeather", "#5a2414", 0.4)
        start = len(b.objects)
        b.box("ChairBack", (0, 0.25, 1.15), (0.72, 0.14, 1.3), hide, 0.06)
        b.ellipsoid("ChairTop", (0, 0.25, 1.78), (0.36, 0.08, 0.12), hide)
        for i in range(4):
            for j in range(6):
                b.ellipsoid("Tuft", (-0.24 + i * 0.16, 0.178, 0.7 + j * 0.19), 0.012, pal.gold, n=8, m=4)
        b.box("ChairSeat", (0, -0.02, 0.5), (0.66, 0.6, 0.14), hide, 0.05)
        for s in (-1, 1):
            b.box("ChairArm", (s * 0.37, 0.0, 0.72), (0.1, 0.55, 0.1), hide, 0.04)
            b.box("ChairPost", (s * 0.37, -0.15, 0.6), (0.06, 0.08, 0.2), pal.wood, 0.01)
        rod(b, "Column", (0, 0, 0.08), (0, 0, 0.45), 0.04, pal.alu)
        for i in range(5):
            a = i / 5 * TAU
            rod(b, "ChairFoot", (0, 0, 0.1), (0.32 * math.cos(a), 0.32 * math.sin(a), 0.05), 0.025, pal.alu)
        w.place(b, start, (0.05, 0.30, 0), 20, 0.95)

    lk = w.look("short", skin="#c09078", age=1.0, jaw=1.06, brow=1.1, beard=0.1)
    w.figure(b, pal, mood, lk, bases.coins, body, suit, lambda b, pal: w.legs(b, pal, mood, suit),
             lambda b, pal: w.case(b, pal, pal.brown, clasp=pal.gold), ground, offset=(-0.08, -0.22, 0), scale=1.6, cuff=pal.shirt)


def queen(b, pal, mood_name="idle"):
    _side(pal, "#1e1410")
    suit = w.cloth(pal, "#8a1e2e", "RedSuit")
    coat = w.cloth(pal, "#a88a64", "CamelCoat")
    mood = w.pose(Arm((-0.27, 0.08, 1.17), (-0.29, 0.10, 0.94), "open", (1, 0, 0), 0.35), w.CARRY_L,
                  head=(-4, 0, 18), stance=(0.11, 0.16, -0.16), lean=(4, 0, 0), crouch=0.02)

    def body(b, pal):
        _suit(b, pal, suit, None)
        op = lambda z: lerp(0.95, 0.7, smooth(0.4, 1.5, z))  # noqa: E731
        fn = w.garment(b, coat, 0.38, 0.14, 0.04, op, 0.014, name="Overcoat")
        for s in (-1, 1):
            w.patch(b, fn, "CoatLapel", op, lambda z: op(z) + 0.3 * smooth(1.2, 1.45, z), 1.2, 1.51, coat, 0.01, 4, 16, s)
        w.collar(b, coat, 1.555, 0.076, 0.8)

    def legs(b, pal):
        w.legs(b, pal, mood, suit, pal.black, 0.85)

    lk = w.woman("long", skin="#8a5a40")
    w.figure(b, pal, mood, lk, bases.coins, body, coat, legs, lambda b, pal: _device(b, pal, w.CARRY_L), shape=w.slim, scale=1.1)


def rook(b, pal, mood_name="idle"):
    _side(pal)
    work = w.cloth(pal, "#3a4a5e", "WorkShirt")
    vest = w.cloth(pal, "#d8641a", "HiVis")
    strip = pal.flat("Reflective", "#c8c8b0", 0.3, 0.4)
    hatm = pal.flat("HardHat", "#e0b020", 0.3)
    mood = w.pose(w.HIP_R, Arm((0.40, -0.02, 1.30), (0.58, -0.10, 1.30), "open", (0, 0, -1), 0.2), stance=(0.18, 0, 0))

    def body(b, pal):
        w.garment(b, work, 0.95, 0.0)
        w.collar(b, work, 1.56, 0.072, 0.3)
        fn = w.garment(b, vest, 0.92, 0.03, 0.03, 0.12, 0.004, name="Vest")
        for z in (1.05, 1.18):
            b.grid("Strip", lambda u, v, z=z: fn(lerp(0.12, TAU - 0.12, u), z + v * 0.04, 0.006), 96, 1, strip)
        for s in (-1, 1):
            w.patch(b, fn, "StripV", 0.5, 0.68, 1.22, 1.48, strip, 0.006, 2, 16, s)

    def ground(b, pal):
        steel = pal.flat("Cabinet", "#7e8488", 0.45, 0.3)
        start = len(b.objects)
        b.box("Cabinet", (0, 0, 0.63), (0.42, 0.55, 1.26), steel, 0.01)
        for i in range(4):
            z = 0.18 + i * 0.305
            out = -0.12 if i == 2 else 0
            b.box("Drawer", (0, -0.28 + out / 2, z), (0.38, 0.03 - out, 0.28), steel, 0.008)
            b.box("Pull", (0, -0.31 + out, z), (0.14, 0.03, 0.025), pal.alu, 0.005)
            b.box("Label", (0, -0.297 + out, z + 0.07), (0.1, 0.005, 0.04), pal.shirt, 0)
        for i in range(5):
            b.box("Folder", (0, -0.37 + i * 0.02, 0.95), (0.32, 0.01, 0.06), pal.paper, 0)
        w.place(b, start, (0.50, 0.0, 0), 10)

    def hat(b, pal):
        w.dome(b, hatm, 0.045, 0.13, 1.12, "HardHat")
        w.brim(b, hatm, 0.048, 0.025, 0.005, r=1.12)
        w.brim(b, hatm, 0.048, 0.07, 0.012, 1.0, 1.12)
        b.tube("HatRidge", [(0, -0.12, 0.08), (0, -0.07, 0.16), (0, 0.0, 0.18), (0, 0.08, 0.16), (0, 0.125, 0.08)], 0.012, hatm, n=8, m=20, up=(1, 0, 0))

    lk = w.look("crop", hat, skin="#a87258", moustache=0.6, beard=0.8, jaw=1.12, age=0.4)
    w.figure(b, pal, mood, lk, bases.coins, body, work, lambda b, pal: w.legs(b, pal, mood, w.cloth(pal, "#5a5040"), pal.brown),
             ground=ground, shape=w.broad(1.1, 0.05), offset=(-0.22, 0.05, 0), scale=1.6, thick=1.1)


def bishop(b, pal, mood_name="idle"):
    _side(pal, "#6a645c")
    suit = w.cloth(pal, "#4a4038", "BrownSuit")
    scarf = w.cloth(pal, "#2e4a6a", "Scarf")
    arm = Arm((0.28, -0.08, 1.15), (0.14, -0.25, 1.20), "open", (0.3, -0.8, 0.5), 0.3)
    mood = w.pose(w.RAISE_R, arm, head=(4, 0, 16), brow_out=(0.004, 0.004))

    def body(b, pal):
        fn = _suit(b, pal, suit, w.cloth(pal, "#6a5a20"))
        b.tube("ScarfWrap", [w.neck(i / 24 * TAU, 1.525, 0.082) for i in range(25)], (0.02, 0.022), scarf, n=12, m=48, up=(0, 0, 1))
        for s, end in ((-1, 0.85), (1, 1.0)):
            w.patch(b, fn, "ScarfEnd", 0.18, 0.5, end, 1.51, scarf, 0.024, 4, 30, s)

    lk = w.look("short", lambda b, pal: w.glasses(b, pal.gold, True, -0.012), skin="#c8a088", age=0.8, beard=0.0, jaw=0.95, nose=1.1)
    w.figure(b, pal, mood, lk, bases.coins, body, suit,
             lambda b, pal: w.legs(b, pal, mood, suit), lambda b, pal: w.book(b, pal, arm, w.cloth(pal, "#1e2a40"), pal.shirt, (0.24, 0.3, 0.09)))


def _bike(b, pal, frame_m, tyre):
    """Upright bicycle facing -Y."""
    rear, front, crank = V(0, 0.52, 0.34), V(0, -0.52, 0.34), V(0, 0.08, 0.30)
    seat, headt, headb = V(0, 0.22, 0.86), V(0, -0.36, 0.88), V(0, -0.40, 0.74)
    for c in (rear, front):
        hoop(b, "Tyre", c, 0.32, 0.022, tyre)
        hoop(b, "Rim", c, 0.295, 0.01, pal.alu)
        for i in range(16):
            a = i / 16 * TAU
            rod(b, "Spoke", c, c + V(0, 0.29 * math.cos(a), 0.29 * math.sin(a)), 0.003, pal.alu, 4)
    for p, q in ((crank, seat), (seat, headt), (crank, headb), (headt, headb), (crank, rear), (seat, rear), (headb, front)):
        rod(b, "Tube", p, q, 0.02, frame_m)
    rod(b, "SeatPost", seat, seat + V(0, 0.02, 0.08), 0.014, pal.alu)
    b.ellipsoid("Saddle", (0, 0.24, 0.95), (0.07, 0.14, 0.03), tyre)
    rod(b, "Stem", headt, (0, -0.38, 1.02), 0.016, pal.alu)
    rod(b, "Bars", (-0.3, -0.38, 1.02), (0.3, -0.38, 1.02), 0.015, tyre)
    hoop(b, "Chainring", crank + V(-0.06, 0, 0), 0.09, 0.01, pal.alu)
    for s in (-1, 1):
        foot = crank + V(s * 0.08, 0.12 * s, -0.1 * s)
        beam(b, "Crank", crank + V(s * 0.08, 0, 0), foot, 0.02, 0.02, pal.alu)
        b.box("Pedal", foot + V(s * 0.05, 0, 0), (0.09, 0.08, 0.02), tyre, 0.004)


def knight(b, pal, mood_name="idle"):
    _side(pal, "#1a1410")
    jersey = w.cloth(pal, "#1e7a8a", "Jersey")
    frame_m = pal.flat("BikeFrame", "#c83a20", 0.3)
    tyre = pal.flat("Tyre", "#141414", 0.8)
    bag = w.cloth(pal, "#2a2a2c", "Bag")
    # The bike stands at his right, angled so both wheels show and the bars meet his hand.
    k = 0.9
    view = Matrix.Rotation(math.radians(28), 4, "Z")
    F = view @ Matrix.Translation((-0.36, 0.16, 0)) @ Matrix.Rotation(math.radians(40), 4, "Z") @ Matrix.Scale(k, 4)
    def ground(b, pal):
        first = len(b.objects)
        _bike(b, pal, frame_m, tyre)
        kit.transform(b, first, F)

    at = F @ V(0.22, -0.38, 1.02)
    off = V(at.x + 0.38, at.y + 0.14, 0)
    grip = at - off
    bar = (F.to_3x3() @ V(1, 0, 0)).normalized()
    mood = w.pose(w.hold((-0.34, 0.02, 1.17), grip + V(0.04, 0.04, 0.05), grip, bar), w.HIP_L,
                  head=(-3, 0, 20), stance=(0.15, 0.06, -0.04), corner=(0.004, 0.004))

    def body(b, pal):
        fn = w.garment(b, jersey, 0.92, 0.02, 0.01)
        w.collar(b, jersey, 1.55, 0.07)
        b.grid("JerseyBand", lambda u, v: fn(u * TAU, lerp(1.28, 1.36, v), 0.005), 64, 2, pal.shirt, closed=True)
        w.strap(b, bag, 0.03)
        b.box("MessengerBag", (0.02, 0.21, 1.22), (0.42, 0.16, 0.32), bag, 0.04)
        b.box("BagFlap", (0.02, 0.295, 1.27), (0.42, 0.02, 0.22), frame_m, 0.008)

    def legs(b, pal):
        w.legs(b, pal, mood, bag, loose=0.88)
        for s in (-1, 1):
            path = spline(w.leg_path(mood, s), 61)
            rod(b, "AnkleBand", path[52], path[55], 0.058, frame_m, 20)
    def hat(b, pal):
        b.grid("BikeHelm", lambda u, v: w.oval(u * TAU, 1.15 * math.cos(v * 1.56) ** 0.7, 0.04 + 0.12 * math.sin(v * 1.56)) + V(0, 0.04 * max(0, -math.cos(u * TAU)) * (1 - v), 0), 48, 16, frame_m, closed=True, cap1=True, solid=0.01)
        for x in (-0.05, 0, 0.05):
            b.ellipsoid("Vent", (x, -0.07 + abs(x) * 0.4, 0.135 - abs(x) * 0.3), (0.012, 0.04, 0.012), tyre, rot=Matrix.Rotation(0.6, 3, "X"))
        for s in (-1, 1):
            b.tube("HelmStrap", [(s * 0.095, -0.02, 0.04), (s * 0.075, -0.03, -0.06), (s * 0.04, -0.06, -0.118), (0, -0.07, -0.128)], 0.004, tyre, n=6, m=12)

    lk = w.look("crop", hat, skin="#6e4630", beard=0.3)
    w.figure(b, pal, mood, lk, bases.coins, body, jersey, legs, ground=ground, offset=off, scale=1.95, gloves=tyre, thick=0.92)


def pawn(b, pal, mood_name="idle"):
    _side(pal, "#5a3a20")
    shirt = w.cloth(pal, "#9ab4d0", "Oxford")
    slacks = w.cloth(pal, "#6a6458", "Slacks")
    lan = w.cloth(pal, "#c03030", "Lanyard")
    mood = w.pose(w.CUP_R, w.HANDLE_L, corner=(0.003, 0.003))

    def body(b, pal):
        fn = w.garment(b, shirt, 0.98, 0.0, 0.01, folds=0.004)
        w.collar(b, shirt, 1.56, 0.07, 0.2)
        w.belt(b, fn, pal.brown, 1.02, 0.04, pal.silver, 0.012)
        for k in range(6):
            w.stud(b, fn, 0, 1.46 - k * 0.08, pal.shirt, 0.006)
        w.pocket(b, fn, 0.55, 1.36, shirt, 0.18, 0.1)
        for s in (-1, 1):
            b.tube("Lanyard", [w.neck(s * 1.3, 1.54, 0.075), fn(s * 0.35, 1.45, 0.012), fn(s * 0.05, 1.27, 0.015)], 0.008, lan, n=6, m=12)
        c = fn(0, 1.21, 0.02)
        b.box("Badge", c, (0.08, 0.008, 0.11), pal.shirt, 0.003)
        b.box("BadgeTop", c + V(0, -0.005, 0.04), (0.08, 0.003, 0.025), lan, 0)
        b.box("BadgePhoto", c + V(0, -0.005, -0.005), (0.035, 0.003, 0.04), slacks, 0)

    def props(b, pal):
        c = V(w.CUP)
        lathe(b, "Cup", [(-0.07, 0.03), (0.08, 0.042)], pal.shirt, c, 32, 1)
        lathe(b, "CupSleeve", [(-0.03, 0.036), (0.03, 0.041)], pal.brown, c, 32, 1)
        lathe(b, "Lid", [(0.08, 0.046), (0.095, 0.044), (0.1, 0.036)], pal.black, c, 32, 1)
        k = V(w.HANDLE) - V(0, 0, 0.12)
        b.box("Laptop", k, (0.025, 0.36, 0.25), pal.flat("Laptop", "#9a9ea4", 0.4, 0.6), 0.008)
        b.ellipsoid("Logo", k + V(0.013, 0, 0), (0.02, 0.02, 0.003), pal.shirt, rot=facing((1, 0, 0)))

    lk = w.look("short", skin="#b88a68", beard=0.2, jaw=0.97)
    w.figure(b, pal, mood, lk, bases.coins, body, shirt, lambda b, pal: w.legs(b, pal, mood, slacks, pal.brown), props, thick=0.92)


CAST = {"king": king, "queen": queen, "rook": rook, "bishop": bishop, "knight": knight, "pawn": pawn}
