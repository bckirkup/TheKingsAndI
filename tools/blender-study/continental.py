"""The Continental side of the Regimental 1776 set."""

from __future__ import annotations

import math
from dataclasses import replace

from mathutils import Matrix

import grenadier as g
import kit
from head import Look
from hessian import _arms, _case, _cloak, _figure, _gorget, _head, _hold, _lapels, _mount, _palette, _ribbon, _sash
from horse import SADDLE, build_horse
from meshkit import TAU, V, facing, frame, lerp, smooth
from moods import MOODS, Arm

BARE = ("ShoulderStrap", "Lace", "CoatBtn", "Turnback", "Pocket", "BackBtn", "Vest", "Collar", "Coat", "Stock", "Waistcoat")


def _side(pal):
    """Shared Continental colours. A pale maple plinth tells the sides apart on the board."""
    _palette(pal)
    pal.base = pal.woodgrain("Base_Maple", "#8a6238", "#b08a58", rough=0.35)
    pal.blue = pal.cloth("Wool_Continental", "#1c2c55", "#2a3e6c")
    pal.red = pal.cloth("Wool_BuffFacing", "#b89a62", "#ccb07a")
    pal.straw = pal.cloth("Wool_Buff", "#c2a878", "#d4bc8e")
    pal.stock = pal.black
    pal.white = pal.gold
    pal.crimson = pal.cloth("Sash_Crimson", "#8a1420", "#a8202c")
    pal.scarlet = pal.cloth("Wool_Scarlet", "#8e1216", "#ad221e")
    pal.linen = pal.cloth("Linen", "#d6d0c0", "#e6e0d2")
    return pal


def _buttons(b, pal, n=8):
    for s in (-1, 1):
        for k in range(n):
            z = 1.44 - k * 0.044
            a = s * (g.coat_open(z) + 0.2)
            g.button(b, pal, f"LapelBtn{s}{k}", g.coat(a, z, 0.014, False), g.coat_n(a, z), 0.011)


def _crossbelt(b, mat, half=0.025, mirror=False, off=0.02):
    m = -1 if mirror else 1
    U = V(m * 0.31, 0, 0.46).normalized()
    kit.band(b, "Belt", (m * -0.02, 0, 1.27), U, V(0, 1, 0).cross(U), half, off, mat)


def _neck(a, z, r):
    return V(r * math.sin(a), 0.012 - (r + 0.004) * math.cos(a), z)


def _hand_frame(arm):
    """Centre of the palm and a frame with +Z out of the palm and +Y along the fingers."""
    wrist = V(arm.wrist)
    fwd = (wrist - V(arm.elbow)).normalized()
    n = V(arm.palm)
    n = (n - fwd * n.dot(fwd)).normalized()
    return wrist + fwd * 0.07, fwd, n, frame(fwd.cross(n), n)


# ---- King: a Continental general ---------------------------------------------

def king(b, pal, mood_name="idle"):
    _side(pal)
    pal.stock = pal.linen
    pal.tache = pal.hairmat("Brow_Auburn", "#5a3020", "#7a4a30")
    sky = pal.cloth("Ribbon_LightBlue", "#4f86c6", "#6a9cd4")
    grip, axis = (-0.33, -0.25, 1.24), (-0.45, -0.45, 0.77)
    mood = replace(MOODS["idle"], head=(-6, 0, 18), stance=(0.16, -0.06, 0.04),
                   right=_hold((-0.32, -0.03, 1.19), (-0.335, -0.18, 1.23), grip, axis),
                   left=MOODS["defiant"].left)

    def body(b, pal):
        g._body(b, pal)
        kit.drop(b, "ShoulderStrap", "Lace", "CoatBtn")
        _lapels(b, pal.red)
        _buttons(b, pal)
        _ribbon(b, sky, 0.04)
        for s in (-1, 1):
            kit.epaulette(b, pal, s, pal.gold)
        kit.scabbard(b, pal)
        b.ellipsoid("Jabot", (0, -0.08, 1.50), (0.03, 0.02, 0.05), pal.linen, deform=lambda q: 1 + 0.08 * math.sin(q.z * 14))

    def props(b, pal):
        # Spyglass: leather barrel and two brass draws.
        M = kit.frame_along(grip, axis)
        P = lambda z: M @ V(0, 0, z)  # noqa: E731
        b.tube("Spyglass", [P(0.02), P(0.30)], lambda t: lerp(0.026, 0.032, t), pal.sling, n=20, m=4)
        b.tube("SpyglassDraw", [P(-0.10), P(0.03)], 0.021, pal.brass, n=20, m=4)
        b.tube("SpyglassDraw2", [P(-0.20), P(-0.10)], 0.017, pal.brass, n=20, m=4)
        for z, r in ((-0.21, 0.022), (-0.11, 0.025), (0.02, 0.03), (0.28, 0.036)):
            b.tube(f"SpyRing{z}", [P(z), P(z + 0.025)], r, pal.brass, n=20, m=2)
        b.ellipsoid("SpyLens", P(0.306), (0.028, 0.028, 0.003), pal.dark, rot=facing(axis))

    hat = lambda b, pal: kit.tricorn(b, pal, pal.felt, pal.gold, cockade=pal.linen, size=1.12, lace=0.014)  # noqa: E731
    look = Look(skin="#b88068", moustache=0, beard=0.2, nose=1.2, brow=1.0, jaw=1.08, age=0.6, hat=hat)
    _figure(b, pal, mood, look, lambda b, pal: kit.booted_legs(b, pal, mood.stance, mood.crouch), body, props, gloves=pal.glove)


# ---- Queen: an aide-de-camp --------------------------------------------------

def queen(b, pal, mood_name="idle"):
    _side(pal)
    pal.straw = pal.linen
    pal.tache = pal.hairmat("Brow_Dark", "#2a1c14", "#46301f")
    green = pal.cloth("Ribbon_Green", "#2e6a3a", "#3e8048")
    cloak = pal.cloth("Cloak_Buff", "#7a6446", "#8e7856")
    paper = pal.flat("Paper", "#d8ccaa", 0.7)
    grip, axis = (-0.36, -0.34, 1.36), (-0.2, -0.1, 1.0)
    mood = replace(MOODS["idle"], head=(-3, 0, 14), lean=(4, 0, 6), stance=(0.14, -0.16, 0.14), crouch=0.02,
                   right=_hold((-0.34, -0.12, 1.24), (-0.37, -0.27, 1.34), grip, axis),
                   left=_hold((0.33, 0.06, 1.20), (0.28, -0.08, 1.05), (0.26, -0.15, 1.03), (0.1, -0.3, 1)))
    mood = replace(mood, face=replace(mood.face, lid_up=(0.3, 0.3), brow_in=(0.002, 0.002)))

    def body(b, pal):
        g._body(b, pal)
        kit.drop(b, "ShoulderStrap", "Lace", "CoatBtn")
        _lapels(b, pal.red)
        _buttons(b, pal)
        _sash(b, pal.crimson)
        _ribbon(b, green, 0.025)
        _gorget(b, pal, pal.gold, pal.gold, pal.blue)
        kit.epaulette(b, pal, 1, pal.gold)
        kit.scabbard(b, pal, (0.24, 0.02, 1.0), (0.12, 0.45, -0.88), 0.75)
        _cloak(b, pal, mood, cloak)

    def props(b, pal):
        # A folded, sealed dispatch held out for delivery.
        M = kit.frame_along(grip, axis, 30)
        R = M.to_3x3()
        b.box("Dispatch", M @ V(0, 0, 0.10), (0.12, 0.022, 0.2), paper, 0.005, R)
        b.box("DispatchFold", M @ V(0, -0.012, 0.15), (0.11, 0.004, 0.09), paper, 0.001, R)
        b.ellipsoid("Seal", M @ V(0, -0.016, 0.11), (0.022, 0.022, 0.007), pal.scarlet, rot=facing(R @ V(0, -1, 0)))
        _case(b, pal, (0.27, -0.17, 0.91))

    def hat(b, pal):
        kit.tricorn(b, pal, pal.felt, pal.felt, cockade=pal.linen, size=1.05)
        kit.feather(b, "Feather", (0.08, -0.04, 0.10), (0.15, 0.1, 1), 0.2, green, (0.02, 0.06, -0.02))

    look = Look(skin="#c08c70", moustache=0, beard=0.3, nose=1.0, jaw=1.0, hat=hat, queue=False)
    _figure(b, pal, mood, look, lambda b, pal: kit.booted_legs(b, pal, mood.stance, mood.crouch), body, props, gloves=pal.glove)


# ---- Rook: a gunner with a field piece ---------------------------------------

def rook(b, pal, mood_name="idle"):
    _side(pal)
    pal.red = pal.scarlet
    pal.tache = pal.hairmat("Brow_Brown", "#2a1a10", "#4a3020")
    carriage = pal.cloth("Carriage_Paint", "#4a5258", "#5c646a")
    bronze = pal.metal("Gun_Bronze", "#a07a3a", 0.4)
    sponge = pal.cloth("Sponge_Wool", "#a89c84", "#c4b8a0")
    grip = (-0.30, -0.22, 1.15)
    mood = replace(MOODS["idle"], head=(0, 0, 18), stance=(0.17, 0.02, -0.02), grip=grip, grip_at=1.15,
                   right=Arm((-0.33, 0.0, 1.22), (-0.31, -0.15, 1.16), "grip"),
                   left=Arm((0.42, 0.04, 1.24), (0.28, -0.01, 1.10), "fist", (-0.3, 1, 0)))

    def body(b, pal):
        g._body(b, pal)
        kit.drop(b, "ShoulderStrap", "Lace", "CoatBtn")
        _lapels(b, pal.red)
        _buttons(b, pal)
        _crossbelt(b, pal.belt)
        c = g.coat(-1.2, 0.97, 0.05, False)
        R = Matrix.Rotation(-1.0, 3, "Z")
        b.box("Pouch", c, (0.2, 0.08, 0.16), pal.sling, 0.015, R)
        g.button(b, pal, "PouchBtn", c + R @ V(0, -0.042, -0.03), R @ V(0, -1, 0), 0.014)
        b.grid("GunBelt", lambda u, v: g.torso(u * TAU, lerp(1.08, 1.13, v), 0.014), 64, 2, pal.belt, closed=True, solid=0.004)

    def props(b, pal):
        x, y, _ = grip
        b.tube("Rammer", [(x, y, 0.0), (x, y, 1.6)], 0.018, pal.wood, n=12, m=4)
        b.tube("RammerHead", [(x, y, 1.55), (x, y, 1.68)], 0.045, pal.wood, n=20, m=4)
        b.tube("RammerBand", [(x, y, 1.55), (x, y, 1.57)], 0.047, pal.iron, n=20, m=2)
        b.tube("Sponge", [(x, y, 0.0), (x, y, 0.16)], lambda t: 0.04 + 0.008 * math.sin(math.pi * t), sponge, n=24, m=16,
               shape=lambda a, t: 1 + 0.08 * math.sin(a * 8 + t * 20) + 0.05 * math.sin(t * 50 + a * 5))

    def broad(p):
        k = 1.07 - 0.07 * smooth(1.48, 1.56, p.z)
        return V(p.x * k, p.y * k, p.z)

    hat = lambda b, pal: kit.tricorn(b, pal, pal.felt, pal.gold, cockade=pal.linen)  # noqa: E731
    look = Look(skin="#a87258", moustache=0, beard=1.2, nose=1.1, brow=1.2, jaw=1.12, age=0.3, hat=hat)
    # The gun stands beside him, angled toward the viewer, with its trail clear of his legs.
    _figure(b, pal, mood, look, lambda b, pal: g._legs(b, pal, mood), body, props, shape=broad,
            offset=(-0.27, 0.27, 0), base=1.8,
            ground=lambda b, pal: kit.cannon(b, pal, (0.30, -0.24, 0), 70, carriage, bronze, 0.8, trail=0.62))


# ---- Bishop: a New England minister ------------------------------------------

def bishop(b, pal, mood_name="idle"):
    _side(pal)
    black = pal.cloth("Wool_Black", "#1a191e", "#28262e")
    gown = pal.cloth("Gown_Black", "#121116", "#1e1c24")
    pal.blue = pal.red = pal.straw = pal.gaiter = black
    pal.hair = pal.hairmat("Hair_Grey", "#6a665e", "#9a958a")
    pal.tache = pal.hairmat("Brow_Grey", "#55504a", "#807a70")
    cover = pal.leather("Book_Leather", "#3a1c12", 0.5)
    pages = pal.flat("Pages", "#cbbd98", 0.7)
    left = Arm((0.27, -0.08, 1.15), (0.14, -0.24, 1.15), "open", (0.1, -0.75, 0.65), 0.3)
    mood = replace(MOODS["idle"], head=(-3, 0, 16), stance=(0.12, 0.02, -0.03),
                   right=Arm((-0.36, -0.10, 1.26), (-0.40, -0.22, 1.48), "open", (0.3, -1, 0), 0.15, 0.3), left=left)
    mood = replace(mood, face=replace(mood.face, brow_in=(-0.002, -0.002), corner=(-0.002, -0.002)))

    def body(b, pal):
        g._body(b, pal)
        kit.drop(b, *BARE)
        robe = kit.closed_coat(b, "Cassock", black, hem=0.16, flare=0.12, folds=0.016, count=14)
        for k in range(16):
            z = 1.40 - k * 0.06
            b.ellipsoid(f"RobeBtn{k}", robe(0, z, 0.004), 0.008, pal.iron, n=10, m=6)
        b.grid("Girdle", lambda u, v: robe(u * TAU, lerp(1.09, 1.16, v), 0.008), 64, 2, gown, closed=True, solid=0.004)
        b.grid("Neckband", lambda u, v: _neck(u * TAU, lerp(1.515, 1.56, v), 0.065), 40, 2, pal.linen, closed=True, solid=0.004)
        for s in (-1, 1):
            def tab(u, v, s=s):
                z = lerp(1.54, 1.40, v)
                x = s * (0.003 + 0.01 * v + u * lerp(0.024, 0.04, v))
                surf = g.torso(0, min(z, 1.53), 0.03).y
                y = lerp(-0.066, min(surf, -0.066), smooth(0, 0.35, v))
                return V(x, min(y, surf) - 0.004, z)
            b.grid(f"Band{s}", tab, 2, 16, pal.linen, solid=0.003, flip=s > 0)
        _cloak(b, pal, mood, gown, hem=0.22, queue=False)

    def legs(b, pal):
        g._legs(b, pal, mood)
        kit.drop(b, "GaiterBtn", "Garter")
        for s, fy in ((-1, mood.stance[1]), (1, mood.stance[2])):
            R = Matrix.Rotation(s * 0.22, 3, "Z")
            b.box(f"ShoeBuckle{s}", V(s * mood.stance[0], fy + 0.01, 0.078) + R @ V(0, -0.09, 0), (0.045, 0.03, 0.012), pal.silver, 0.002, R)

    def props(b, pal):
        kit.drop(b, "CuffBtn")
        # The Bible rests in the palm, cover turned outward.
        palm, fwd, n, R = _hand_frame(left)
        R = R @ Matrix.Rotation(math.pi / 2, 3, "Z")
        c = palm + n * 0.055 + fwd * 0.02
        b.box("BookPages", c, (0.17, 0.23, 0.05), pages, 0.003, R)
        for i in (-1, 1):
            b.box(f"BookCover{i}", c + R @ V(0, 0, i * 0.03), (0.185, 0.245, 0.01), cover, 0.003, R)
        b.box("BookSpine", c + R @ V(-0.09, 0, 0), (0.012, 0.245, 0.07), cover, 0.004, R)
        b.box("BookClasp", c + R @ V(0.09, 0, 0), (0.015, 0.03, 0.075), pal.brass, 0.002, R)
        for i in (-1, 1):
            b.box(f"BookRuleV{i}", c + R @ V(i * 0.065, 0, 0.036), (0.008, 0.19, 0.003), pal.gold, 0, R)
            b.box(f"BookRuleH{i}", c + R @ V(0, i * 0.095, 0.036), (0.138, 0.008, 0.003), pal.gold, 0, R)

    hat = lambda b, pal: kit.brimmed_hat(b, pal.felt, pal.black, pal.silver, height=0.21, taper=0.64, brim=0.2, round_top=0.12)  # noqa: E731
    look = Look(skin="#b8846c", moustache=0, beard=0.2, nose=1.2, brow=1.1, jaw=0.96, age=0.9, hair="loose", hat=hat)
    _figure(b, pal, mood, look, legs, body, props)


# ---- Knight: a light dragoon -------------------------------------------------

def knight(b, pal, mood_name="idle"):
    _side(pal)
    pal.blue = pal.cloth("Wool_Brown", "#4a2c1c", "#5e3a26")
    pal.red = pal.linen
    pal.brass = pal.silver
    pal.straw = pal.cloth("Buckskin", "#b8a07a", "#cbb48e")
    crest = pal.hairmat("Crest", "#2a1c14", "#5a4030")
    coat = pal.leather("Horse_Grey", "#77736c", 0.7)
    mane = pal.hairmat("Mane_Grey", "#4a4642", "#7a756e")
    cloth = pal.cloth("Shabraque_Scarlet", "#7a1418", "#961e20")

    b.group("Base")
    kit.plinth(b, pal, 1.6)
    first = len(b.objects)
    b.group("Horse")
    bit = build_horse(b, pal, coat, mane, cloth, pal.linen, lift=1.0)
    T = Matrix.Translation(SADDLE - V(0, 0, 0.93))
    grip, axis = (-0.36, -0.30, 1.36), (-0.2, -0.1, 1.0)
    mood = replace(MOODS["idle"], head=(-2, 0, 40),
                   right=_hold((-0.40, -0.08, 1.28), (-0.38, -0.23, 1.35), grip, axis),
                   left=Arm((0.27, -0.08, 1.18), (0.10, -0.30, 1.14), "fist", (-1, 0, -0.3)))
    start = len(b.objects)
    b.group("Rider")
    g._body(b, pal)
    kit.drop(b, "ShoulderStrap", "Lace", "CoatBtn", "Turnback", "Pocket")
    kit.reshape(b, start, lambda p: V(p.x, p.y, 0.95 + (p.z - 0.95) * 0.3) if p.z < 0.95 else p)
    _lapels(b, pal.linen)
    _buttons(b, pal)
    _crossbelt(b, pal.belt)
    kit.epaulette(b, pal, 1, pal.silver)
    _arms(b, pal, mood, pal.glove)
    kit.sword(b, pal, grip, axis, 0.8, curve=0.1, roll=40)
    kit.since(b, start, g.Posture(mood).warp)
    kit.transform(b, start, T)
    M = _mount(b, pal, first, T, bit)
    hat = lambda b, pal: kit.dragoon_cap(b, pal, pal.black, pal.scarlet, crest, pal.silver)  # noqa: E731
    look = Look(skin="#b8846a", moustache=0, beard=0.4, hat=hat)
    # Head follows the same crouch and lean as the rider.
    _head(b, pal, mood, look, M @ T @ g.Posture(mood).full)


# ---- Pawn: a militiaman in a hunting shirt -----------------------------------

def pawn(b, pal, mood_name="idle"):
    _side(pal)
    shirt = pal.cloth("Hunting_Linen", "#8e7c5c", "#a8946e")
    trim = pal.cloth("Fringe", "#7a6648", "#927c5a")
    pal.blue = pal.red = shirt
    pal.straw = pal.cloth("Overalls", "#a89c80", "#bcb096")
    pal.hair = pal.hairmat("Hair_Brown", "#3a2616", "#5e4028")
    pal.tache = pal.hairmat("Brow_Brown", "#2e1e12", "#4a3220")
    pal.sling = pal.leather("Leather_Brown", "#4e2e1a", 0.5)
    felt = pal.cloth("Felt_Brown", "#2e241c", "#40342a")
    horn = pal.leather("Horn", "#b09a70", 0.35)
    mood = MOODS[mood_name]
    if mood_name == "idle":
        mood = replace(mood, face=replace(mood.face, lid_up=(0.3, 0.3), brow_in=(0.002, 0.002)))
    elif mood_name == "defiant":
        mood = replace(mood, left=Arm((0.40, 0.05, 1.24), (0.26, 0.0, 1.10), "fist", (-0.3, 1, 0)))

    def legs(b, pal):
        kit.trousers(b, pal, mood.stance, mood.crouch, pal.straw)

    def body(b, pal):
        g._body(b, pal)
        kit.drop(b, *BARE)
        fn = kit.closed_coat(b, "HuntingShirt", shirt, hem=0.76, flare=0.07, folds=0.012)
        kit.fringe(b, "HemFringe", [fn(i / 110 * TAU, 0.765) for i in range(110)], trim, 0.06)

        # Shoulder cape with a fringed edge.
        def edge(a):
            return 1.37 - 0.05 * abs(math.cos(a))

        def lift(v):
            return 0.006 + 0.016 * v

        def cape(u, v):
            a = lerp(0.12, TAU - 0.12, u)
            return g.torso(a, lerp(1.53, edge(a), v), 0.016 + lift(v))
        b.grid("ShirtCape", cape, 100, 16, shirt, solid=0.005, flip=True)
        kit.fringe(b, "CapeFringe", [cape(i / 90, 1) for i in range(91)], trim, 0.045, 0.008)
        # Overlapping front edge.
        b.grid("FrontEdge", lambda u, v: fn(lerp(0.05, 0.14, u), lerp(0.77, 1.32, v), 0.005), 2, 30, trim, solid=0.003)
        b.grid("Kerchief", lambda u, v: _neck(u * TAU, lerp(1.515, 1.555, v), 0.068 + 0.002 * math.sin(v * 9)), 40, 3, pal.scarlet, closed=True, solid=0.005)
        b.ellipsoid("KerchiefKnot", (0, -0.07, 1.525), (0.022, 0.018, 0.02), pal.scarlet)
        for s in (-1, 1):
            b.tube(f"KerchiefEnd{s}", [(0, -0.075, 1.52), g.torso(s * 0.12, 1.48, 0.04), g.torso(s * 0.2, 1.43, 0.04)],
                   lambda t: (lerp(0.018, 0.006, t), 0.005), pal.scarlet, n=8, m=8)
        b.grid("WaistBelt", lambda u, v: fn(u * TAU, lerp(1.08, 1.13, v), 0.01), 64, 2, pal.sling, closed=True, solid=0.005)
        b.box("BeltBuckle", fn(0, 1.105, 0.014), (0.05, 0.01, 0.05), pal.brass, 0.003)

        # Straps ride over the cape and drop onto the shirt below it.
        def over(extra):
            def off(p):
                a = math.atan2(p.x, -p.y)
                e = edge(a)
                return extra + lerp(0.006, 0.026, smooth(e - 0.07, e, p.z)) * lerp(1.0, 0.45, smooth(e, 1.5, p.z))
            return off
        _crossbelt(b, pal.sling, 0.011, off=over(0.0))
        _crossbelt(b, pal.sling, 0.018, mirror=True, off=over(0.007))
        c = fn(-1.15, 1.0, 0.05)
        b.tube("PowderHorn", [c + V(0, 0.08, 0.04), c, c + V(0.03, -0.1, 0.02), c + V(0.06, -0.15, 0.09)], lambda t: lerp(0.04, 0.008, t), horn, n=14, m=16)
        b.ellipsoid("HornCap", c + V(0, 0.08, 0.04), (0.04, 0.04, 0.01), pal.wood, rot=facing((0, 1, 0.4)))
        b.ellipsoid("ShotBag", fn(1.25, 0.96, 0.04), (0.04, 0.09, 0.09), pal.sling)

    def props(b, pal):
        kit.drop(b, "CuffBtn")
        start = len(b.objects)
        g._musket(b, pal, mood)
        kit.drop(b, "Bayonet")
        if not mood.carried and (mood.crouch or any(mood.lean)):
            # Undo the rigid warp _figure applies and swing the planted musket instead.
            pose, at = g.Posture(mood), V(mood.grip)
            kit.transform(b, start, pose.full.inverted() @ g._swing(at, pose.full @ at))

    hat = lambda b, pal: kit.brimmed_hat(b, felt, pal.black, height=0.115, taper=0.92, brim=0.19, cock=1.0, round_top=0.35)  # noqa: E731
    look = Look(skin="#b07a5c", moustache=0, beard=1.0, nose=1.0, jaw=1.0, hair="loose", hat=hat)
    _figure(b, pal, mood, look, legs, body, props)


CAST = {"king": king, "queen": queen, "rook": rook, "bishop": bishop, "knight": knight, "pawn": pawn}
