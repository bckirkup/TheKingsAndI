"""The Hessian side of the Regimental 1776 set."""

from __future__ import annotations

import math
from dataclasses import replace

from mathutils import Matrix

import grenadier as g
import kit
from head import Look, build_head
from horse import SADDLE, build_horse
from meshkit import TAU, V, facing, gauss, lerp, smooth
from moods import MOODS, Arm


def _palette(pal):
    pal.gold = pal.metal("Gold_Lace", "#d8a640", 0.38)
    pal.silver = pal.metal("Silver", "#c8c8c4", 0.3)
    pal.felt = pal.cloth("Felt_Black", "#121112", "#1e1c1d")
    pal.felt.node_tree.nodes.get("Principled BSDF").inputs["Sheen Weight"].default_value = 0.05
    pal.glove = pal.leather("Glove_Buff", "#c9b48a", 0.5)
    return pal


def _head(b, pal, mood, look, M=Matrix.Identity(4), scale=1.06):
    b.group("Head")
    b.root = b.empty("HeadPivot", (0, 0, 0))
    neck = V(0, 0.01, 1.58)
    b.root.matrix_world = M @ g._about(neck, g._euler(mood.head)) @ Matrix.Translation((0, 0, 1.705)) @ Matrix.Scale(scale, 4)
    build_head(b, pal, mood.face, mood.cap_tilt, look)
    b.root = None


def _arms(b, pal, mood, gloves=None):
    skin = pal.skin_plain
    if gloves is not None:
        pal.skin_plain = gloves
    g._arms(b, pal, mood)
    pal.skin_plain = skin


def _figure(b, pal, mood, look, legs, body, props=None, gloves=None, shape=None, offset=(0, 0, 0), base=1.0, ground=None):
    """Assemble a standing figure. `props(b, pal)` builds hand-held items in rest space."""
    pose = g.Posture(mood)
    b.group("Base")
    kit.plinth(b, pal, base)
    if ground:
        ground(b, pal)
    first = len(b.objects)
    b.group("Legs")
    legs(b, pal)
    start = len(b.objects)
    b.group("Body")
    body(b, pal)
    if shape:
        kit.reshape(b, start, shape)
    kit.since(b, start, pose.warp)
    start = len(b.objects)
    b.group("Arms")
    _arms(b, pal, mood, gloves)
    if props:
        props(b, pal)
    kit.since(b, start, lambda o: pose.warp(o, rigid=True))
    T = Matrix.Translation(offset)
    kit.transform(b, first, T)
    _head(b, pal, mood, look, T @ pose.full)


def _hold(elbow, wrist, at, axis):
    return Arm(elbow, wrist, "grip", hold=(at, axis))


def _lapels(b, mat, trim=None, width=0.36, z0=1.10, z1=1.47):
    for s in (-1, 1):
        kit.coat_patch(b, f"Lapel{s}", 0.0, lambda z: width * (0.6 + 0.6 * smooth(1.1, 1.45, z)), z0, z1, 0.008, mat, s=s)
        if trim:
            kit.coat_patch(b, f"LapelEdge{s}", lambda z: width * (0.6 + 0.6 * smooth(1.1, 1.45, z)) - 0.06,
                           lambda z: width * (0.6 + 0.6 * smooth(1.1, 1.45, z)), z0, z1, 0.012, trim, nu=2, s=s)


def _edging(b, mat, width=0.07):
    for s in (-1, 1):
        kit.coat_patch(b, f"Edging{s}", 0.0, width, 0.62, 1.50, 0.012, mat, nu=2, nv=40, s=s)


def _sash(b, mat, z=1.10):
    b.grid("WaistSash", lambda u, v: g.torso(u * TAU, z + (v - 0.5) * 0.08, 0.016 + 0.004 * math.sin(v * 12)), 64, 8, mat, closed=True, solid=0.005)
    k = g.torso(0.75, z, 0.05)
    b.ellipsoid("SashKnot", k, (0.04, 0.03, 0.045), mat)
    for i in (-1, 1):
        e = k + V(0.03 * i + 0.02, -0.04, -0.26 - 0.03 * i)
        b.tube(f"SashEnd{i}", [k, k.lerp(e, 0.5) + V(0, -0.02, 0), e], (0.022, 0.01), mat, n=10, m=8)
        b.tube(f"SashTassel{i}", [e, e + V(0, 0, -0.09)], lambda t: lerp(0.018, 0.035, t), mat, n=14, m=4)


def _ribbon(b, mat, half=0.04):
    U = V(-0.31, 0, 0.46).normalized()
    kit.band(b, "OrderRibbon", (0.02, 0, 1.27), U, V(0, 1, 0).cross(U), half, 0.022, mat)


def _aiguillette(b, mat):
    # Aiguillette: braided loops from the right shoulder to the chest.
    top = V(-0.20, -0.02, 1.48)
    end, _ = g.on_coat(V(0, 0, 1.40), (-0.45, -1, 0), 0.03)
    for i, sag in enumerate((0.10, 0.16, 0.22)):
        mid, _ = g.on_coat(V(0, 0, 1.42 - sag), (-1.0, -1, 0), 0.04)
        b.tube(f"Aiguillette{i}", [top, top.lerp(mid, 0.5) + V(-0.01, -0.06, -0.02), mid, end], 0.007, mat, n=8, m=24,
               shape=lambda a, t: 1 + 0.2 * math.sin(t * 120 + a * 2))
    for i in (-1, 1):
        b.tube(f"AigTip{i}", [end, end + V(0.012 * i, -0.01, -0.12)], 0.007, mat, n=8, m=4)


def _gorget(b, pal, plate, trim, cord):
    # Military neck stocks buckle at the back.
    y, z = 0.083, 1.574
    for nm, c, size in (("T", (0, y, z + 0.010), (0.036, 0.006, 0.005)), ("B", (0, y, z - 0.010), (0.036, 0.006, 0.005)),
                        ("L", (0.016, y + 0.001, z), (0.005, 0.006, 0.024)), ("R", (-0.016, y + 0.001, z), (0.005, 0.006, 0.024)),
                        ("P", (0, y - 0.001, z), (0.003, 0.005, 0.022))):
        b.box(f"StockBuckle{nm}", c, size, plate, 0.0015)

    # Gorget: a crescent plate hung below the collar.
    def gorget(u, v, lift=0.0):
        t = 2 * u - 1
        a = t * 0.66
        depth = 0.006 + 0.044 * (1 - t * t) ** 0.9
        top = 1.508 + 0.034 * t * t
        zz = top - depth * v
        return g.torso(a, zz, 0.034 + 0.012 * smooth(1.49, 1.54, zz) + lift + 0.008 * math.sin(math.pi * v) * (1 - t * t))
    b.grid("Gorget", lambda u, v: gorget(u, v), 32, 8, plate, solid=0.004, flip=True)
    b.tube("GorgetRim", [gorget(i / 24, 1.0, 0.001) for i in range(25)], 0.003, trim, n=6, m=40, up=(0, 0, 1))
    c = gorget(0.5, 0.5, 0.004)
    b.ellipsoid("GorgetBoss", c, (0.015, 0.015, 0.006), trim, rot=facing((0, -1, 0.6)))
    for s, u in ((-1, 0.04), (1, 0.96)):
        e = gorget(u, 0.5)
        g.button(b, pal, f"GorgetBoss{s}", e + V(0, -0.004, 0), (s * 0.5, -1, 0.3), 0.008)
        b.tube(f"GorgetCord{s}", [e, g.torso(s * 0.7, 1.55, 0.03), V(s * 0.06, -0.01, 1.56)], 0.004, cord, n=6, m=8)



def _cloak(b, pal, mood, cloth, trim=None, hem=0.40, queue=True):
    # Cloak thrown back from the shoulders.
    def cape(u, v, off=0.0):
        span = lerp(1.9, 1.45, v)
        a = lerp(span, TAU - span, u)
        r = lerp(0.16, 0.38, v ** 0.8) + off + 0.025 * v * math.sin(u * 34)
        z = lerp(1.53, hem, v)
        hang = V(r * 1.15 * math.sin(a), 0.03 - r * 0.85 * math.cos(a) + 0.14 * v * v, z)
        yoke = g.coat(a, min(1.515, max(z, 1.40)), 0.03 + off, False)
        yoke.z = z
        return yoke.lerp(hang, smooth(0.0, 0.3, v))
    b.grid("Cloak", cape, 100, 30, cloth, solid=0.01, flip=True)
    b.grid("CloakCape", lambda u, v: cape(u, v * 0.25, 0.015), 100, 8, cloth, solid=0.008, flip=True)
    if trim is not None:
        b.grid("CloakHem", lambda u, v: cape(u, lerp(0.23, 0.25, v), 0.02), 100, 1, trim, flip=True)
    if not queue:
        return

    # The queue hangs from the turned head and lies over the cloak.
    H = g._about(V(0, 0.01, 1.58), g._euler(mood.head)) @ Matrix.Translation((0, 0, 1.705)) @ Matrix.Scale(1.06, 4)
    root, bow = H @ V(0, 0.075, -0.05), H @ V(0, 0.1, -0.1)
    pts = [root, bow]
    for v in (0.0, 0.06, 0.12, 0.18):
        p = cape(0.5, v, 0.015)
        pts.append(V(bow.x * (1 - v * 2), max(p.y, 0.11) + 0.03, p.z))
    b.tube("Queue", pts, lambda t: lerp(0.017, 0.009, t), pal.black, n=12, m=30)


def _case(b, pal, c):
    R = Matrix.Rotation(0.5, 3, "Z")
    c = V(c)
    b.box("Case", c, (0.26, 0.06, 0.2), pal.sling, 0.01, R)
    b.box("CaseFlap", c + R @ V(0, -0.032, 0.03), (0.265, 0.012, 0.14), pal.sling, 0.005, R)
    g.button(b, pal, "CaseClasp", c + R @ V(0, -0.04, -0.02), R @ V(0, -1, 0), 0.018)


def _mount(b, pal, first, T, bit, turn=-35):
    for s in (-1, 1):
        hip, knee, ank = V(s * 0.12, 0.0, 1.53), V(s * 0.36, -0.26, 1.30), V(s * 0.36, -0.14, 0.86)
        kit.leg(b, pal, s, [hip, knee, knee.lerp(ank, 0.35) + V(0, 0.01, 0), ank], 0.5)
        st = len(b.objects)
        g._shoe(b, pal, s, ank)
        kit.transform(b, st, Matrix.Translation((0, 0, ank.z - 0.08)))
        b.tube(f"Stirrup{s}", [(s * 0.27, -0.12, 1.45), (s * 0.37, -0.18, 0.80)], 0.01, pal.black, n=6, m=4)
        hand = T @ V(0.08, -0.36, 1.13)
        b.tube(f"Rein{s}", [bit + V(s * 0.08, 0, 0), (bit + hand) / 2 + V(s * 0.2, 0, -0.1), hand], 0.008, pal.black, n=6, m=16)
    kit.scabbard(b, pal, (0.36, -0.05, 1.50), (0.08, 0.75, -0.65), hilt=False)

    # Fit horse and rider to the plinth, turned so the horse reads in profile.
    M = Matrix.Rotation(math.radians(turn), 4, "Z") @ Matrix.Scale(0.78, 4) @ Matrix.Translation((0, 0.12, 0))
    kit.transform(b, first, M)
    return M


# ---- King: a general of Hesse-Kassel -----------------------------------------

def king(b, pal, mood_name="idle"):
    _palette(pal)
    pal.straw = pal.cloth("Wool_Buff", "#c4ab7c", "#d6c094")
    pal.white = pal.gold
    pal.tache = pal.hairmat("Brow_Grey", "#6e675e", "#a39b8e")
    sky = pal.cloth("Ribbon_Sky", "#3d6fa8", "#5488c0")
    sash = pal.cloth("Sash_Silver", "#a8a49c", "#c9c4ba")
    grip, axis = (-0.36, -0.26, 1.22), (-0.08, -0.12, 1.0)
    mood = replace(MOODS["idle"], head=(-6, 0, 16), lean=(-3, 0, 0), stance=(0.15, 0.02, -0.06),
                   right=_hold((-0.35, -0.04, 1.18), (-0.36, -0.19, 1.21), grip, axis),
                   left=Arm((0.40, 0.05, 1.24), (0.275, -0.01, 1.10), "fist", (-0.3, 1, 0)))

    def body(b, pal):
        g._body(b, pal)
        kit.drop(b, "ShoulderStrap", "WaistBelt")
        _lapels(b, pal.red, pal.gold)
        _edging(b, pal.gold)
        _sash(b, sash)
        _ribbon(b, sky)
        p, n = g.on_coat(V(0, 0, 1.33), (0.75, -1, 0), 0.02)
        kit.star(b, "OrderStar", p, n, 0.05, pal.silver)
        b.ellipsoid("StarCentre", p + n * 0.012, (0.018, 0.018, 0.006), pal.gold, rot=facing(n))
        for s in (-1, 1):
            kit.epaulette(b, pal, s, pal.gold)
        kit.scabbard(b, pal, (0.24, -0.02, 1.0), (0.1, 0.6, -0.8), hilt=False)
        b.ellipsoid("Cravat", (0, -0.075, 1.50), (0.03, 0.02, 0.05), pal.belt)

    def stout(p):
        k = 1 + 0.10 * gauss(p.z, 1.12, 0.2)
        return V(p.x * k, p.y * (k + (0.12 * gauss(p.z, 1.1, 0.16) if p.y < 0 else 0)), p.z)

    hat = lambda b, pal: kit.tricorn(b, pal, pal.felt, pal.gold, plume=pal.belt, cockade=pal.red, size=1.15, lace=0.018)  # noqa: E731
    look = Look(skin="#b47c62", moustache=0, beard=0.3, nose=1.15, brow=1.2, jaw=1.1, age=1.0, hat=hat)
    _figure(b, pal, mood, look, lambda b, pal: kit.booted_legs(b, pal, mood.stance, mood.crouch), body,
            lambda b, pal: kit.sword(b, pal, grip, axis, 0.72, roll=60), gloves=pal.glove, shape=stout)


# ---- Queen: a staff officer --------------------------------------------------

def queen(b, pal, mood_name="idle"):
    _palette(pal)
    pal.straw = pal.cloth("Wool_Ivory", "#cfc6b0", "#e0d8c4")
    pal.white = pal.silver
    pal.brass = pal.silver
    pal.stock = pal.black
    pal.tache = pal.hairmat("Brow_Dark", "#2a1c14", "#46301f")
    cloak = pal.cloth("Cloak_Grey", "#2c3038", "#3c414a")
    sash = pal.cloth("Sash_Silver", "#a8a49c", "#c9c4ba")
    grip, axis = (-0.40, -0.30, 1.30), (-0.25, -0.3, 0.92)
    mood = replace(MOODS["idle"], head=(-4, 0, 22), lean=(5, 0, -8), stance=(0.15, 0.16, -0.18), crouch=0.03,
                   right=_hold((-0.36, -0.10, 1.26), (-0.40, -0.23, 1.29), grip, axis),
                   left=_hold((0.33, 0.06, 1.20), (0.28, -0.08, 1.05), (0.26, -0.15, 1.03), (0.1, -0.3, 1)))
    mood = replace(mood, face=replace(mood.face, lid_up=(0.28, 0.28), corner=(0.0, 0.002), brow_in=(-0.002, -0.002)))

    def body(b, pal):
        g._body(b, pal)
        kit.drop(b, "ShoulderStrap")
        _lapels(b, pal.red, pal.silver, 0.32)
        _edging(b, pal.silver, 0.05)
        _sash(b, sash)
        kit.epaulette(b, pal, 1, pal.silver)
        _aiguillette(b, pal.silver)
        kit.scabbard(b, pal, (0.25, -0.04, 1.0), (0.12, 0.35, -0.93), 0.75, hilt=False)

        _gorget(b, pal, pal.silver, pal.gold, pal.red)
        _cloak(b, pal, mood, cloak, pal.silver)

    def props(b, pal):
        kit.sword(b, pal, grip, axis, 0.72, roll=60)
        _case(b, pal, (0.27, -0.17, 0.91))

    def hat(b, pal):
        kit.tricorn(b, pal, pal.felt, pal.silver, cockade=pal.red, size=1.05, lace=0.015)
        kit.feather(b, "Feather", (0.08, -0.04, 0.10), (0.15, 0.1, 1), 0.2, pal.red, (0.02, 0.06, -0.02))

    look = Look(skin="#b8846a", moustache=0, beard=0.4, nose=1.05, brow=1.05, jaw=1.04, age=0.2, hat=hat, queue=False)
    _figure(b, pal, mood, look, lambda b, pal: kit.booted_legs(b, pal, mood.stance, mood.crouch), body, props, gloves=pal.glove)


# ---- Rook: an artilleryman with a pile of shot -------------------------------

def rook(b, pal, mood_name="idle"):
    _palette(pal)
    pal.stock = pal.black
    pal.tache = pal.hairmat("Brow_Brown", "#2a1a10", "#4a3020")
    shot = pal.metal("Shot_Iron", "#2c2c2e", 0.55)
    grip = (-0.36, -0.16, 1.15)
    mood = replace(MOODS["idle"], head=(0, 0, 18), stance=(0.19, 0.02, -0.02), grip=grip, grip_at=1.15,
                   right=Arm((-0.34, 0.02, 1.22), (-0.37, -0.09, 1.16), "grip"),
                   left=Arm((0.42, 0.04, 1.24), (0.28, -0.01, 1.10), "fist", (-0.3, 1, 0)))

    def body(b, pal):
        g._body(b, pal)
        kit.drop(b, "ShoulderStrap", "Lace")
        _lapels(b, pal.red)
        for s in (-1, 1):
            for k in range(7):
                z = 1.44 - k * 0.05
                a = s * (g.coat_open(z) + 0.22)
                g.button(b, pal, f"LapelBtn{s}{k}", g.coat(a, z, 0.014, False), g.coat_n(a, z), 0.011)
        g._equipment(b, pal)
        kit.drop(b, "MatchCase", "Sword")
        # Powder horn at the hip.
        c = V(0.25, -0.12, 1.0)
        b.tube("PowderHorn", [c + V(0, 0.08, 0.04), c, c + V(-0.02, -0.1, 0.02), c + V(-0.04, -0.16, 0.09)], lambda t: lerp(0.04, 0.008, t), pal.glove, n=14, m=16)
        b.ellipsoid("HornCap", c + V(0, 0.08, 0.04), (0.04, 0.04, 0.01), pal.brass, rot=facing((0, 1, 0.4)))

    def broad(p):
        k = 1.08 - 0.08 * smooth(1.48, 1.56, p.z)
        return V(p.x * k, p.y * k, p.z)

    def props(b, pal):
        x, y, _ = grip
        b.tube("Linstock", [(x, y, 0.0), (x, y, 1.55)], 0.016, pal.wood, n=12, m=4)
        b.tube("LinstockSpike", [(x, y, 1.55), (x, y, 1.75)], lambda t: lerp(0.016, 0.002, t), pal.iron, n=10, m=4)
        for s in (-1, 1):
            pts = [(x, y, 1.52), (x + s * 0.07, y, 1.55), (x + s * 0.09, y, 1.63), (x + s * 0.05, y, 1.66)]
            b.tube(f"LinstockArm{s}", pts, 0.009, pal.iron, n=8, m=12)
            b.ellipsoid(f"Match{s}", pts[-1], 0.014, pal.ember)
        coil = [(x + 0.024 * math.cos(t * 0.5), y + 0.024 * math.sin(t * 0.5), 1.30 + t * 0.003) for t in range(60)]
        b.tube("SlowMatch", coil, 0.006, pal.glove, n=6, m=120)

    pal.ember = pal.flat("Ember", "#ff6a20", 0.5)
    bsdf = pal.ember.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Emission Color"].default_value = (1, 0.3, 0.05, 1)
    bsdf.inputs["Emission Strength"].default_value = 6

    hat = lambda b, pal: kit.tricorn(b, pal, pal.felt, pal.gold, cockade=pal.red)  # noqa: E731
    look = Look(skin="#a87258", moustache=0, beard=1.3, nose=1.2, brow=1.25, jaw=1.14, age=0.4, hat=hat)
    _figure(b, pal, mood, look, lambda b, pal: g._legs(b, pal, mood), body, props, shape=broad,
            offset=(-0.14, 0.12, 0), base=1.4, ground=lambda b, pal: kit.shot_pile(b, shot, (0.25, -0.22, 0), 0.07, 3))


# ---- Pawn: a musketeer -------------------------------------------------------

def pawn(b, pal, mood_name="idle"):
    _palette(pal)
    pal.red = pal.cloth("Wool_Yellow", "#b8861c", "#cfa02e")
    pal.tache = pal.hairmat("Brow_Fair", "#4a3420", "#6e5034")
    mood = MOODS[mood_name]
    if mood_name == "idle":
        mood = replace(mood, face=replace(mood.face, lid_up=(0.3, 0.3), brow_in=(0.002, 0.002)))
    hat = lambda b, pal: kit.tricorn(b, pal, pal.felt, pal.white, cockade=pal.red, size=0.95)  # noqa: E731
    look = Look(skin="#b8846a", moustache=0, beard=0.5, nose=0.95, jaw=0.97, hat=hat)
    g.build_grenadier(b, pal, mood, look=look)


# ---- Knight: a hussar --------------------------------------------------------

def knight(b, pal, mood_name="idle"):
    _palette(pal)
    dolman = pal.cloth("Dolman_Green", "#173a2a", "#24503a")
    pal.blue = dolman
    pal.straw = pal.cloth("Breeches_Red", "#7e1418", "#9a2020")
    fur = pal.hairmat("Fur", "#2a201a", "#4e3e32")
    horse_coat = pal.leather("Horse_Bay", "#4e2c1c", 0.62)
    mane = pal.hairmat("Mane", "#120e0c", "#2a201a")

    b.group("Base")
    kit.plinth(b, pal, 1.6)
    first = len(b.objects)
    b.group("Horse")
    bit = build_horse(b, pal, horse_coat, mane, pal.red, pal.gold, lift=1.0)

    seat = SADDLE - V(0, 0, 0.93)  # rider rest space -> horse space
    T = Matrix.Translation(seat)
    grip, axis = (-0.36, -0.30, 1.36), (-0.2, -0.1, 1.0)
    mood = replace(MOODS["idle"], head=(-2, 0, 40), lean=(4, 0, 0),
                   right=_hold((-0.40, -0.08, 1.28), (-0.38, -0.23, 1.35), grip, axis),
                   left=Arm((0.27, -0.08, 1.18), (0.10, -0.30, 1.14), "fist", (-1, 0, -0.3)))
    start = len(b.objects)
    b.group("Rider")
    g._body(b, pal)
    kit.drop(b, "Coat", "Turnback", "Lace", "CoatBtn", "ShoulderStrap", "Pocket", "BackBtn", "Vest", "Waistcoat")
    b.grid("Dolman", lambda u, v: g.torso(u * TAU, lerp(0.90, 1.54, v), 0.012), 64, 40, dolman, closed=True, solid=0.006)
    for k in range(12):
        z = 1.44 - k * 0.027
        w = lerp(0.75, 0.45, k / 11)
        b.tube(f"Braid{k}", [g.torso(lerp(-w, w, i / 8), z, 0.017) for i in range(9)], 0.006, pal.gold, n=6, m=16, up=(0, 0, 1))
        for a in (-w, 0, w):
            g.button(b, pal, f"BraidBtn{k}{a}", g.torso(a, z, 0.022), g.torso_n(a, z), 0.01)
    b.grid("BarrelSash", lambda u, v: g.torso(u * TAU, lerp(1.04, 1.12, v), 0.022 + 0.005 * math.sin(v * 18)), 64, 12, pal.gold, closed=True)
    # Pelisse slung over the left shoulder.
    def pel(u, v):
        a = lerp(1.2, 4.4, u)
        z = lerp(1.47 - 0.25 * smooth(2.0, 4.4, a), 1.0, v)
        p = g.torso(a, max(z, 1.0), 0.05 + 0.08 * v)
        return p
    b.grid("Pelisse", pel, 40, 16, pal.red, solid=0.012, flip=True)
    for nm, pts in (("PelTop", [pel(i / 20, 0) for i in range(21)]), ("PelBot", [pel(i / 20, 1) for i in range(21)]),
                    ("PelL", [pel(0, i / 8) for i in range(9)]), ("PelR", [pel(1, i / 8) for i in range(9)])):
        b.tube(nm, pts, 0.025, fur, n=10, m=30, up=(0, 0, 1) if nm in ("PelTop", "PelBot") else (1, 0, 0), shape=lambda a, t: 1 + 0.15 * math.sin(t * 80 + a * 3))
    _arms(b, pal, mood, pal.glove)
    kit.sword(b, pal, grip, axis, 0.8, curve=0.16, roll=10)
    kit.since(b, start, g.Posture(mood).warp)
    kit.transform(b, start, T)

    M = _mount(b, pal, first, T, bit)
    hat = lambda b, pal: kit.mirliton(b, pal, pal.felt, pal.red, pal.gold, pal.belt)  # noqa: E731
    look = Look(skin="#b07a5e", moustache=0.8, beard=0.6, hat=hat)
    # Head follows the same crouch and lean as the rider.
    _head(b, pal, mood, look, M @ T @ g.Posture(mood).full)


CAST = {"king": king, "queen": queen, "rook": rook, "bishop": g.build_grenadier, "knight": knight, "pawn": pawn}
