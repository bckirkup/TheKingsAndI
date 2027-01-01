"""Shared figure assembly, clothing, headgear, and props for the later sets."""

from __future__ import annotations

import math
from dataclasses import replace

from mathutils import Matrix

import grenadier as g
import kit
from head import Look, head_point
from hessian import _cloak, _head, _hold, _palette
from meshkit import TAU, V, facing, frame, gauss, lerp, profile, smooth, spline
from moods import MOODS, Arm, Face

hold = _hold
cloak = _cloak

# ---- Stock poses -------------------------------------------------------------

REST_R = Arm((-0.27, 0.02, 1.17), (-0.29, -0.04, 0.93), "open", (1, 0, 0), 0.35)
REST_L = Arm((0.27, 0.02, 1.17), (0.29, -0.04, 0.93), "open", (-1, 0, 0), 0.35)
HIP_R = Arm((-0.40, 0.05, 1.24), (-0.26, 0.0, 1.10), "fist", (0.3, 1, 0))
HIP_L = Arm((0.40, 0.05, 1.24), (0.26, 0.0, 1.10), "fist", (-0.3, 1, 0))
# Right hand holds an upright staff at STAFF.
STAFF = (-0.35, -0.16, 1.18)
STAFF_R = _hold((-0.34, 0.0, 1.20), (-0.36, -0.09, 1.18), STAFF, (0, 0, 1))
# Left hand carries something in front of the chest.
CARRY_L = Arm((0.27, -0.08, 1.15), (0.14, -0.24, 1.15), "open", (0.1, -0.75, 0.65), 0.3)
TRAY_L = Arm((0.27, -0.08, 1.15), (0.16, -0.27, 1.14), "open", (0, 0, 1), 0.15)
RAISE_R = Arm((-0.36, -0.10, 1.26), (-0.40, -0.22, 1.48), "open", (0.3, -1, 0), 0.15, 0.3)
# Left hand hangs holding a handle at HANDLE.
HANDLE = (0.30, -0.06, 0.88)
HANDLE_L = _hold((0.28, 0.02, 1.17), (0.30, -0.03, 0.95), HANDLE, (0, 1, 0))
# Right hand holds a cup or small upright item at CUP.
CUP = (-0.24, -0.30, 1.16)
CUP_R = _hold((-0.30, -0.04, 1.17), (-0.28, -0.24, 1.16), CUP, (0, 0, 1))


def brace(elbow, contact, outward, fwd, curl=0.25):
    """Open hand laid flat on a surface at `contact`, fingers running along `fwd`."""
    n = V(outward).normalized()
    f = V(fwd)
    f = (f - n * f.dot(n)).normalized()
    wrist = V(contact) + n * 0.024 - f * 0.07
    # The hand continues the forearm, so settle the wrist along that line.
    for _ in range(4):
        f = wrist - V(elbow)
        f = (f - n * f.dot(n)).normalized()
        wrist = V(contact) + n * 0.022 - f * 0.07
    return Arm(tuple(elbow), tuple(wrist), "open", tuple(-n), curl)


def pose(right=REST_R, left=REST_L, head=(-3, 0, 16), stance=(0.14, 0.02, -0.04), lean=(0, 0, 0), crouch=0.0, **face):
    f = dict(lid_up=(0.28, 0.28))
    f.update(face)
    return replace(MOODS["idle"], face=Face(**f), head=head, stance=stance, lean=lean, crouch=crouch, right=right, left=left)


def look(hair="short", hat=None, **kw):
    kw.setdefault("moustache", 0)
    kw.setdefault("beard", 0.3)
    return Look(hair=hair, hat=hat or (lambda b, pal: None), relative=True, **kw)


def woman(hair="bun", hat=None, **kw):
    base = dict(beard=0, soft=1.0, jaw=0.9, nose=0.85, brow=0.7)
    base.update(kw)
    return look(hair, hat, **base)


# ---- Materials ---------------------------------------------------------------

def shade(hexstr, k):
    h = hexstr.lstrip("#")
    return "#" + "".join(f"{max(0, min(255, int(int(h[i:i + 2], 16) * k))):02x}" for i in (0, 2, 4))


def cloth(pal, color, name="Cloth"):
    return pal.cloth(name, color, shade(color, 1.18))


def setup(pal, hair="#3a2616"):
    _palette(pal)
    pal.hair = pal.hairmat("Hair", hair, shade(hair, 1.5))
    pal.tache = pal.hairmat("Brow", shade(hair, 0.85), shade(hair, 1.3))
    pal.linen = cloth(pal, "#d6d0c0", "Linen")
    pal.paper = pal.flat("Paper", "#d8ccaa", 0.7)
    pal.brown = pal.leather("Leather_Brown", "#4e2e1a", 0.45)
    return pal


def glow(pal, color, strength=1.5):
    from materials import srgb
    m = pal.flat("Glow", color, 0.3)
    n = m.node_tree.nodes.get("Principled BSDF")
    n.inputs["Emission Color"].default_value = (*srgb(color), 1)
    n.inputs["Emission Strength"].default_value = strength
    return m


def textured(pal, name, a, c, rough=0.7, scale=12, bump=0.6, kind="noise"):
    """Stone, earth, mail, and other rough surfaces."""
    from materials import _set
    mat, nt, bsdf = pal._new(name, a, rough, 0.9 if kind == "mail" else 0.0)
    if kind == "mail":
        tc = nt.nodes.new("ShaderNodeTexCoord")
        vor = nt.nodes.new("ShaderNodeTexVoronoi")
        vor.feature = "DISTANCE_TO_EDGE"
        vor.inputs["Scale"].default_value = scale
        vor.inputs["Randomness"].default_value = 0.15
        nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
        fac = vor.outputs["Distance"]
        nt.links.new(pal._ramp(nt, fac, c, a, 0.05, 0.2), bsdf.inputs["Base Color"])
        pal._bump(nt, bsdf, fac, bump, 0.004)
        return mat
    fac = pal._noise(nt, scale, 8)
    nt.links.new(pal._ramp(nt, fac, a, c, 0.35, 0.65), bsdf.inputs["Base Color"])
    pal._bump(nt, bsdf, pal._noise(nt, scale * 4, 6), bump, 0.01)
    _set(bsdf, "Specular IOR Level", 0.3)
    return mat


# ---- Assembly ----------------------------------------------------------------

def broad(k=1.08, belly=0.0):
    def f(p):
        s = 1 + (k - 1) * (1 - smooth(1.48, 1.56, p.z)) + belly * gauss(p.z, 1.12, 0.18)
        y = s + (belly * 1.3 * gauss(p.z, 1.1, 0.16) if p.y < 0 else 0)
        return V(p.x * s, p.y * y, p.z)
    return f


def slim(p):
    """Narrower shoulders and waist, fuller chest and hips."""
    fade = 1 - smooth(1.47, 1.56, p.z)
    sx = 0.88 - 0.1 * gauss(p.z, 1.14, 0.1) + 0.14 * gauss(p.z, 0.92, 0.12)
    sy = 0.92 - 0.06 * gauss(p.z, 1.14, 0.1) + 0.08 * gauss(p.z, 0.92, 0.12)
    y = p.y * lerp(1, sy, fade)
    if p.y < 0:
        y -= 0.035 * gauss(p.z, 1.33, 0.07) * gauss(abs(p.x), 0.08, 0.08)
    return V(p.x * lerp(1, sx, fade), y, p.z)


def arm_path(s, arm, inset=0.0):
    elbow, wrist = V(arm.elbow), V(arm.wrist)
    root = V(s * (0.14 - inset), 0.008, 1.392)
    joint = V(s * (0.215 - inset), 0.008, 1.408)
    down = (elbow - joint).normalized()
    joint.z += 0.012 * smooth(-0.6, 0.2, down.z)
    down = (elbow - joint).normalized()
    return spline([root, joint, joint + down * 0.11, elbow, elbow.lerp(wrist, 0.5), wrist], 41)


def arms(b, pal, mood, sleeve, cuff=None, gloves=None, thick=1.0, bell=0.0, inset=0.0, hand=1.0, grip_l=0.026):
    skin = pal.skin_plain
    if gloves is not None:
        pal.skin_plain = gloves
    keys = [(0, 0.05), (0.1, 0.057), (0.2, 0.057), (0.35, 0.053), (0.55, 0.048), (0.75, 0.045), (1, 0.04)]
    for s, arm in ((-1, mood.right), (1, mood.left)):
        path = arm_path(s, arm, inset)
        fold = lambda a, t: 1 + 0.05 * math.sin(t * 45 + 1.5 * math.sin(a)) * gauss(t, 0.58, 0.14)  # noqa: E731
        b.tube(f"Sleeve{s}", path, lambda t: profile(keys, t)[0] * thick + bell * smooth(0.55, 1, t) ** 1.5, sleeve, n=28, m=40, shape=fold)
        if cuff is not None:
            r = 0.044 * thick + bell
            b.tube(f"Cuff{s}", path[35:], lambda t: r + 0.004, cuff, n=28, m=6)
        dirv = (path[-1] - path[-4]).normalized()
        if arm.hand == "grip":
            at, axis = arm.hold or (mood.grip, mood.barrel)
            g._grip(b, pal, s, path[-1], V(at), V(axis).normalized(), grip_l if s > 0 else 0.026)
        else:
            g._hand(b, pal, s, path[-1], dirv, replace(arm, scale=arm.scale * hand))
    pal.skin_plain = skin


def figure(b, pal, mood, lk, base, body, sleeve, legs=None, props=None, ground=None, shape=None,
           offset=(0, 0, 0), scale=1.0, **arm_kw):
    """Assemble a standing figure on `base(b, pal, scale)`."""
    post = g.Posture(mood)
    b.group("Base")
    base(b, pal, scale)
    if ground:
        ground(b, pal)
    first = len(b.objects)
    b.group("Legs")
    if legs:
        legs(b, pal)
    start = len(b.objects)
    b.group("Body")
    body(b, pal)
    if shape:
        kit.reshape(b, start, shape)
    kit.since(b, start, post.warp)
    start = len(b.objects)
    b.group("Arms")
    if shape is slim:
        arm_kw.setdefault("inset", 0.025)
        arm_kw.setdefault("thick", 0.85)
        arm_kw.setdefault("hand", 0.88)
    arms(b, pal, mood, sleeve, **arm_kw)
    if props:
        props(b, pal)
    kit.since(b, start, lambda o: post.warp(o, rigid=True))
    T = Matrix.Translation(offset)
    kit.transform(b, first, T)
    _head(b, pal, mood, lk, T @ post.full)


# ---- Clothing ----------------------------------------------------------------

def garment(b, mat, hem=0.80, flare=0.04, off=0.016, opening=0.0, folds=0.008, count=12, name="Garment", top=1.53):
    """Tunic, jacket, coat, or robe. Returns fn(a, z, extra)."""
    def fn(a, z, extra=0.0):
        if z >= 1.08:
            return g.torso(a, z, off + extra)
        drop = 1.08 - z
        t = drop / max(0.01, 1.08 - hem)
        w, f, bk = profile(g.TORSO, 1.08)
        hip = 0.025 * smooth(0.0, 0.18, drop)
        fold = folds * t ** 0.8 * (math.sin(a * count + 0.5 * t) + 0.4 * math.sin(a * (count * 2 + 1) + 2))
        e = off + extra + flare * t + hip + fold
        s, c = math.sin(a), math.cos(a)
        return V((w + e) * math.copysign(abs(s) ** 0.9, s), -((f if c > 0 else bk) + e) * math.copysign(abs(c) ** 0.9, c), z)

    def grid(u, v):
        z = lerp(hem, 1.42, v / 0.75) if v < 0.75 else lerp(1.42, top, (v - 0.75) / 0.25)
        o = opening(z) if callable(opening) else opening
        return fn(lerp(o, TAU - o, u), z)
    b.grid(name, grid, 128, 70, mat, closed=opening == 0, solid=0.008)
    return fn


def patch(b, fn, name, a0, a1, z0, z1, mat, off=0.006, nu=8, nv=12, s=1, solid=0.004):
    """Panel on a garment. a0, a1 may be callables of z."""
    def p(u, v):
        z = lerp(z0, z1, v)
        lo = a0(z) if callable(a0) else a0
        hi = a1(z) if callable(a1) else a1
        return fn(s * lerp(lo, hi, u), z, off)
    return b.grid(name, p, nu, nv, mat, solid=solid, flip=s < 0)


def normal(fn, a, z):
    p = fn(a, z)
    return (fn(a + 0.01, z) - p).cross(fn(a, z + 0.01) - p).normalized()


def stud(b, fn, a, z, mat, r=0.01, off=0.006):
    n = normal(fn, a, z)
    b.ellipsoid("Stud", fn(a, z, off), (r, r, r * 0.45), mat, rot=facing(n), n=12, m=6)


def belt(b, fn, mat, z=1.10, h=0.05, buckle=None, off=0.01):
    b.grid("Belt", lambda u, v: fn(u * TAU, z + (v - 0.5) * h, off), 96, 2, mat, closed=True, solid=0.005)
    if buckle is not None:
        b.box("Buckle", fn(0, z, off + 0.005), (0.055, 0.012, h * 1.05), buckle, 0.003)


def neck(a, z, r):
    return V(r * math.sin(a), 0.012 - (r + 0.004) * math.cos(a), z)


def collar(b, mat, top=1.565, r=0.07, gap=0.0, name="Collar"):
    def p(u, v):
        a = lerp(gap, TAU - gap, u)
        return g.torso(a, 1.515, 0.02).lerp(neck(a, top - 0.01 * max(0, math.cos(a)), r), v)
    b.grid(name, p, 48, 6, mat, closed=gap == 0, solid=0.006)


def suit_front(b, fn, lapel, shirt, tie=None, low=1.24, width=0.42, vest=None):
    """Open V of a tailored jacket with shirt, lapels, and tie."""
    span = lambda z: width * smooth(low, 1.53, z) ** 0.8 + 0.001  # noqa: E731
    patch(b, fn, "ShirtV", lambda z: -span(z), span, low, 1.53, shirt, 0.004, 12, 24)
    if vest is not None:
        patch(b, fn, "VestV", lambda z: -span(z), span, low, 1.40, vest, 0.007, 12, 12)
    for s in (-1, 1):
        outer = lambda z: span(z) + 0.26 * math.sin(math.pi * min(1, (z - low) / (1.52 - low)) * 0.85 + 0.1)  # noqa: E731
        patch(b, fn, f"Lapel{s}", span, outer, low, 1.51, lapel, 0.012, 6, 24, s)
    if tie is not None:
        z0 = 1.39 if vest is not None else low + 0.02
        patch(b, fn, "Tie", lambda z: -lerp(0.11, 0.06, (z - z0) / (1.52 - z0)), lambda z: lerp(0.11, 0.06, (z - z0) / (1.52 - z0)), z0, 1.52, tie, 0.011, 4, 16)
        b.ellipsoid("TieKnot", fn(0, 1.515, 0.016), (0.02, 0.012, 0.02), tie)
    collar(b, shirt, 1.56, 0.068, 0.15, "ShirtCollar")


def pocket(b, fn, a, z, mat, w=0.22, h=0.12, flap=None, button=None):
    patch(b, fn, "Pocket", a - w, a + w, z - h, z, mat, 0.008, 6, 6)
    patch(b, fn, "PocketFlap", a - w - 0.01, a + w + 0.01, z - 0.04, z + 0.005, flap or mat, 0.014, 6, 2)
    if button is not None:
        stud(b, fn, a, z - 0.025, button, 0.008, 0.017)


def strap(b, mat, half=0.02, mirror=False, off=0.012):
    m = -1 if mirror else 1
    U = V(m * 0.31, 0, 0.46).normalized()
    kit.band(b, "Strap", (m * -0.02, 0, 1.27), U, V(0, 1, 0).cross(U), half, off, mat)


def braces(b, fn, mat, a=0.6, w=0.09, z0=1.1, off=0.01):
    """Vertical straps over both shoulders."""
    for s in (-1, 1):
        for c in (a, math.pi - a):
            patch(b, fn, "Brace", c - w, c + w, z0, 1.475, mat, off, 2, 20, s)


def leg_path(mood, s):
    half, ry, ly = mood.stance
    c = mood.crouch
    fy = ry if s < 0 else ly
    return [V(s * 0.092, 0.01, 0.98 - c), V(s * lerp(0.092, half, 0.6), fy * 0.6 - 0.01 - 1.6 * c, 0.53 - 0.4 * c),
            V(s * lerp(0.092, half, 0.8), fy * 0.8 + 0.012 - c, 0.38 - 0.2 * c), V(s * half, fy + 0.01, 0.08)]


def legs(b, pal, mood, mat, shoe=None, loose=1.0, boot=None, boot_top=0.7, baggy=0.0):
    """Trousers or hose. `boot_top` is the fraction down the leg where boots begin."""
    keep = pal.black
    pal.black = shoe or boot or keep
    b.ellipsoid("Seat", (0, 0.01, 0.93 - mood.crouch), (0.17, 0.112, 0.12), mat, n=32, m=16)
    keys = [(0, 0.095, 0.1), (0.25, 0.088, 0.094), (0.5, 0.066, 0.072), (0.7, 0.062, 0.068), (1.0, 0.054, 0.06)]
    for s in (-1, 1):
        pts = leg_path(mood, s)
        path = spline(pts, 61)
        wr = lambda a, t: 1 + 0.04 * math.sin(t * 50 + 2 * math.sin(a)) * (gauss(t, 0.5, 0.1) + smooth(0.8, 1, t))  # noqa: E731
        end = int(boot_top * 60) if boot is not None else 60

        def r(t, end=end):
            q = t * end / 60
            w, d = profile(keys, q)
            k = loose + baggy * smooth(0.6, 0.95, t)
            return (w * k, d * k)
        b.tube(f"Leg{s}", path[: end + 1], r, mat, n=28, m=44, shape=wr)
        if boot is not None:
            def rb(t):
                w, d = profile(g.LEG, lerp(boot_top - 0.03, 1, t))
                return (w + 0.014, d + 0.014)
            b.tube(f"Boot{s}", path[end - 2:], rb, boot, n=28, m=20, shape=lambda a, t: 1 + 0.03 * math.sin(t * 40))
        g._shoe(b, pal, s, pts[-1])
    pal.black = keep


# ---- Headgear ----------------------------------------------------------------

def oval(a, r, z, grow=0.0):
    return V((0.093 * r + grow) * math.sin(a), 0.004 - (0.111 * r + grow) * math.cos(a), z)


def dome(b, mat, z0=0.04, h=0.12, r=1.0, name="Dome", grow=0.0, sq=0.8):
    def p(a, v, lift=0.0):
        e = v * math.pi / 2 * 0.995
        return oval(a, r * math.cos(e) ** sq, z0 + (h + lift) * math.sin(e), grow + lift)
    b.grid(name, lambda u, v: p(u * TAU, v), 64, 20, mat, closed=True, cap1=True)
    return p


def ring(b, name, mat, z0, z1, r0=1.0, r1=1.0, grow=0.0, cap=False, n=64):
    return b.grid(name, lambda u, v: oval(u * TAU, lerp(r0, r1, v), lerp(z0, z1, v), grow), n, 4, mat, closed=True, cap1=cap)


def brim(b, mat, z=0.04, reach=0.05, drop=0.01, span=None, r=1.0, grow=0.0):
    """Full brim, or a front peak when `span` is given."""
    def p(u, v):
        a = u * TAU if span is None else lerp(-span, span, u)
        k = 1.0 if span is None else math.sin(math.pi * u) ** 0.6
        return oval(a, r, z - drop * v * k, grow + reach * v * k)
    b.grid("Brim", p, 64 if span is None else 32, 4, mat, closed=span is None, solid=0.006, flip=True)


def peaked_cap(b, pal, mat, band, peak, badge, cord=None):
    ring(b, "CapBand", band, 0.04, 0.085, grow=0.002)

    def top(u, v):
        a = u * TAU
        front = math.cos(a)
        r = lerp(1.0, 1.25, smooth(0, 0.7, v)) * (1 - 0.97 * smooth(0.72, 1, v))
        z = 0.08 + (0.035 + 0.015 * front) * smooth(0, 0.75, v) + 0.01 * smooth(0.7, 1, v)
        return oval(a, r, z, 0.002)
    b.grid("CapTop", top, 64, 20, mat, closed=True, cap1=True)
    brim(b, peak, 0.045, 0.065, 0.025, 1.15)
    kit.star(b, "CapBadge", oval(0, 1.0, 0.07, 0.006), (0, -1, 0.1), 0.022, badge, 8)
    if cord is not None:
        b.tube("CapCord", [oval(a, 1, 0.05, 0.007) for a in (-1.3, -0.65, 0, 0.65, 1.3)], 0.005, cord, n=8, m=24, up=(0, 0, 1))


def helmet(b, mat, strap_mat=None, flare=0.016, h=0.115):
    """Rounded steel helmet with a flared rim."""
    def p(u, v):
        a = u * TAU
        back = 0.5 - 0.5 * math.cos(a)
        z0 = 0.04 - 0.05 * back
        if v < 0.15:
            t = v / 0.15
            return oval(a, 1.08, z0 + 0.02 * t, 0.012 + flare * (1 - t))
        e = (v - 0.15) / 0.85 * math.pi / 2 * 0.995
        return oval(a, 1.08 * math.cos(e) ** 0.75, z0 + 0.02 + (h + 0.04 * back - 0.02) * math.sin(e), 0.012 * (1 - e / 1.6))
    b.grid("Helmet", p, 64, 24, mat, closed=True, cap1=True, solid=0.005)
    if strap_mat is not None:
        for s in (-1, 1):
            b.tube("ChinStrap", [(s * 0.088, -0.01, 0.03), (s * 0.075, -0.03, -0.06), (s * 0.045, -0.06, -0.115), (0, -0.07, -0.128)], 0.005, strap_mat, n=6, m=16)
    return p


def top_hat(b, mat, band, h=0.2, r=1.05):
    ring(b, "HatCrown", mat, 0.045, 0.045 + h, 1.0, r, cap=True)
    ring(b, "HatBand", band, 0.047, 0.08, 1.0, 1.0 + (r - 1) * 0.035 / h, 0.003)
    b.grid("HatBrim", lambda u, v: oval(u * TAU, 1, 0.047 + v * v * (0.025 * abs(math.sin(u * TAU)) - 0.008 * abs(math.cos(u * TAU))), 0.055 * v), 64, 6, mat, closed=True, solid=0.006, flip=True)


def crown(b, pal, gold, gem, points=8, h=0.05, spike=0.07, velvet=None):
    def p(u, v):
        a = u * TAU
        k = 1 - abs(((u * points + 0.5) % 1) * 2 - 1)
        return oval(a, 1.0 + 0.12 * v, 0.05 + (h + spike * k ** 2) * v, 0.006)
    b.grid("Crown", p, points * 16, 6, gold, closed=True, solid=0.006)
    for i in range(points):
        a = i / points * TAU
        b.ellipsoid("CrownTip", oval(a, 1.12, 0.05 + h + spike, 0.006), 0.011, gold, n=12, m=8)
        b.ellipsoid("Gem", oval(a, 1.03, 0.05 + h * 0.5, 0.01), (0.012, 0.012, 0.007), gem, rot=facing((math.sin(a), -math.cos(a), 0)), n=12, m=6)
    if velvet is not None:
        dome(b, velvet, 0.06, 0.1, 0.98, "Velvet")


def glasses(b, mat, half=False, z=-0.004):
    for s in (-1, 1):
        c = V(s * 0.033, -0.108, z)
        rng = (math.pi, TAU) if half else (0, TAU)
        pts = [c + V(0.021 * math.cos(a), 0.006 * s * math.cos(a), 0.016 * math.sin(a)) for a in (lerp(*rng, i / 24) for i in range(25))]
        if half:
            pts.append(pts[0])
        b.tube("Rim", pts, 0.0018, mat, n=6, m=48)
        b.tube("Temple", [c + V(s * 0.021, 0.006, 0), (s * 0.078, -0.05, 0.005), (s * 0.08, 0.02, 0.005)], 0.0016, mat, n=6, m=8)
    b.tube("Bridge", [(-0.012, -0.114, z), (0, -0.118, z + 0.004), (0.012, -0.114, z)], 0.0018, mat, n=6, m=6)


def coif(b, mat, grow=0.012, low=-0.2):
    """Hood or mail coif framing the face."""
    def p(u, v):
        z = lerp(low, 0.118, v)
        o = profile([(-0.2, 0.0), (-0.13, 0.0), (-0.11, 0.55), (-0.06, 0.95), (0.0, 1.0), (0.035, 0.8), (0.05, 0.0), (0.2, 0.0)], z)[0]
        o = max(0.0, o)
        a = lerp(o, TAU - o, u)
        if z < -0.06:
            t = smooth(-0.06, low, z)
            top = head_point(a, -0.06, 1, inflate=grow)
            rr = lerp(0.075, 0.17, t ** 2)
            return top.lerp(V(rr * math.sin(a), 0.012 - rr * 0.9 * math.cos(a), z), smooth(0, 0.5, t)) if t < 0.5 else V(rr * math.sin(a), 0.012 - rr * 0.9 * math.cos(a), z)
        return head_point(a, z, 1, inflate=grow)
    b.grid("Coif", p, 64, 48, mat, solid=0.006)


# ---- Props -------------------------------------------------------------------

def rod(b, name, p0, p1, r, mat, n=14):
    return b.tube(name, [p0, p1], r, mat, n=n, m=2)


def beam(b, name, p0, p1, w, d, mat, bevel=0.004, x=(1, 0, 0)):
    p0, p1 = V(p0), V(p1)
    return b.box(name, (p0 + p1) / 2, (w, d, (p1 - p0).length), mat, bevel, frame(x, p1 - p0))


def hoop(b, name, c, r, thick, mat, axis=(1, 0, 0), n=40):
    R = facing(axis)
    c = V(c)
    pts = [c + R @ V(r * math.cos(i / n * TAU), r * math.sin(i / n * TAU), 0) for i in range(n + 1)]
    return b.tube(name, pts, thick, mat, n=8, m=n * 2, up=axis)


def lathe(b, name, keys, mat, c=(0, 0, 0), n=96, m=None, mod=None, smooth_shade=True):
    """Revolve (z, r) keys with straight segments. `mod(a, z)` scales the radius."""
    pts = []
    for (z0, r0), (z1, r1) in zip(keys, keys[1:]):
        k = m or max(1, int(math.hypot(z1 - z0, r1 - r0) / 0.03))
        pts += [(lerp(z0, z1, i / k), lerp(r0, r1, i / k)) for i in range(k)]
    pts.append(keys[-1])
    c = V(c)

    def p(u, v):
        z, r = pts[round(v * (len(pts) - 1))]
        a = u * TAU
        if mod:
            r *= mod(a, z)
        return c + V(r * math.cos(a), r * math.sin(a), z)
    return b.grid(name, p, n, len(pts) - 1, mat, closed=True, cap0=True, cap1=True, smooth_shade=smooth_shade)


def turned(b, name, keys, mat, c=(0, 0, 0), n=96, m=120, mod=None):
    """Smoothly revolved profile."""
    c = V(c)
    z0, z1 = keys[0][0], keys[-1][0]

    def p(u, v):
        z = lerp(z0, z1, v)
        r = max(0.002, profile(keys, z)[0])
        a = u * TAU
        if mod:
            r *= mod(a, z)
        return c + V(r * math.cos(a), r * math.sin(a), z)
    return b.grid(name, p, n, m, mat, closed=True, cap0=True, cap1=True)


def held(arm, lift=0.05, spin=math.pi / 2):
    """Centre and frame of an object resting in an open hand; +Z leaves the palm."""
    wrist = V(arm.wrist)
    fwd = (wrist - V(arm.elbow)).normalized()
    n = V(arm.palm)
    n = (n - fwd * n.dot(fwd)).normalized()
    R = frame(fwd.cross(n), n) @ Matrix.Rotation(spin, 3, "Z")
    return wrist + fwd * 0.09 + n * lift, R


def book(b, pal, arm, cover, trim=None, size=(0.17, 0.23, 0.05)):
    w, h, t = size
    c, R = held(arm, 0.03 + t / 2)
    b.box("Pages", c, size, pal.paper, 0.003, R)
    for i in (-1, 1):
        b.box("Cover", c + R @ V(0, 0, i * (t / 2 + 0.005)), (w + 0.015, h + 0.015, 0.01), cover, 0.003, R)
        if trim is not None:
            b.box("Rule", c + R @ V(i * w * 0.38, 0, t / 2 + 0.011), (0.008, h * 0.82, 0.003), trim, 0, R)
            b.box("Rule", c + R @ V(0, i * h * 0.41, t / 2 + 0.011), (w * 0.8, 0.008, 0.003), trim, 0, R)
    b.box("Spine", c + R @ V(-w / 2 - 0.005, 0, 0), (0.012, h + 0.015, t + 0.02), cover, 0.004, R)
    return c, R


def case(b, pal, mat, size=(0.09, 0.42, 0.3), at=HANDLE, clasp=None):
    c = V(at) - V(0, 0, size[2] / 2 + 0.05)
    b.box("Case", c, size, mat, 0.015)
    hoop_pts = [V(at) + V(0, -0.07, -0.06), V(at) + V(0, -0.06, 0), V(at) + V(0, 0.06, 0), V(at) + V(0, 0.07, -0.06)]
    b.tube("CaseHandle", hoop_pts, 0.012, mat, n=8, m=12, up=(1, 0, 0))
    if clasp is not None:
        for i in (-1, 1):
            b.box("Clasp", c + V(size[0] / 2, i * size[1] * 0.28, size[2] * 0.3), (0.01, 0.04, 0.04), clasp, 0.002)
    return c


def scroll(b, pal, at, axis, length=0.3, r=0.024, seal=None):
    at, axis = V(at), V(axis).normalized()
    rod(b, "Scroll", at - axis * length * 0.4, at + axis * length * 0.6, r, pal.paper, 20)
    if seal is not None:
        m = at + axis * length * 0.35
        rod(b, "ScrollTie", m, m + axis * 0.02, r + 0.003, seal, 20)


def cross(b, c, size, mat, R=None, depth=0.01):
    R = R or Matrix.Identity(3)
    c = V(c)
    b.box("CrossV", c, (size * 0.22, depth, size), mat, 0.002, R)
    b.box("CrossH", c + R @ V(0, 0, size * 0.15), (size * 0.65, depth, size * 0.22), mat, 0.002, R)


def place(b, start, at, turn=0.0, scale=1.0):
    kit.transform(b, start, Matrix.Translation(V(at)) @ Matrix.Rotation(math.radians(turn), 4, "Z") @ Matrix.Scale(scale, 4))
