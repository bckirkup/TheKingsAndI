"""Shared parts for the character sets: hats, boots, props, and body reshaping."""

from __future__ import annotations

import math

import bpy
from mathutils import Matrix

import grenadier as g
from meshkit import TAU, V, facing, frame, gauss, lerp, profile, smooth, spline


def drop(b, *prefixes):
    """Remove parts built by a shared builder."""
    keep = []
    for o in b.objects:
        if o.name.startswith(prefixes):
            bpy.data.objects.remove(o)
        else:
            keep.append(o)
    b.objects[:] = keep


def since(b, start, fn):
    for o in b.objects[start:]:
        fn(o)


def transform(b, start, M):
    since(b, start, lambda o: o.data.transform(M))


def reshape(b, start, fn):
    for o in b.objects[start:]:
        for v in o.data.vertices:
            v.co = fn(v.co.copy())
        o.data.update()


def band(b, name, centre, across, normal_c, half, off, mat, n=96, t0=0.0, t1=1.0):
    # `off` may be a callable of height.
    """A strap projected onto the coat around an axis."""
    U = V(across).normalized()
    N = V(normal_c).normalized()
    W = N.cross(U).normalized()
    C = V(centre)
    rows = []
    for i in range(n + 1):
        a = lerp(t0, t1, i / n) * TAU
        ray = U * math.cos(a) + W * math.sin(a)
        row = []
        for k in range(5):
            p, nrm = g.on_coat(C + N * lerp(-half, half, k / 4), ray, 0.0)
            row.append((p + nrm * (off(p) if callable(off) else off), nrm))
        rows.append(row)
    p, nrm = rows[0][2]
    du = rows[0][4][0] - rows[0][0][0]
    dv = rows[1][2][0] - p
    flip = du.cross(dv).dot(nrm) < 0
    return b.grid(name, lambda u, v: rows[round(v * n)][round(u * 4)][0], 4, n, mat, solid=0.005, flip=flip)


def coat_patch(b, name, a0, a1, z0, z1, off, mat, nu=8, nv=16, s=1, solid=0.004):
    """Patch on the coat. a0/a1 are offsets from the front opening, or callables of z."""
    def fn(u, v):
        z = lerp(z0, z1, v)
        lo = a0(z) if callable(a0) else a0
        hi = a1(z) if callable(a1) else a1
        a = g.coat_open(z) + lerp(lo, hi, u)
        return g.coat(s * a, z, off, False)
    return b.grid(name, fn, nu, nv, mat, solid=solid, flip=s < 0)


# ---- Hats -------------------------------------------------------------------

def tricorn(b, pal, felt, trim, plume=None, cockade=None, size=1.0, lace=0.012, z0=0.04):
    """Three-cornered cocked hat, one point forward."""
    def crown(u, v):
        a = u * TAU
        e = v * math.pi / 2 * 0.995
        r = math.cos(e) ** 0.8
        return V(0.094 * r * math.sin(a), 0.004 - 0.112 * r * math.cos(a), z0 + 0.105 * math.sin(e))
    b.grid("HatCrown", crown, 48, 16, felt, closed=True, cap1=True)

    def brim(a, v, lift=0.0):
        # Each side of the brim is folded up steeply; the three corners pinch to a low point.
        q = ((a % (TAU / 3)) / (TAU / 3))  # 0..1 between corners
        c = abs(2 * q - 1)  # 1 at a corner
        phi = (q - 0.5) * TAU / 3
        apo = 0.122 * (0.6 + 0.4 * size)
        tri = apo / math.cos(phi) * (1 - 0.18 * c ** 4)
        d = V(math.sin(a), -math.cos(a), 0)
        inner = V(0.09 * math.sin(a), -0.108 * math.cos(a), 0)
        wall = max(0.0, 1 - c ** 2.5)
        height = (0.05 + 0.065 * wall) * (0.5 + 0.5 * size)
        foot = d * max(tri * 0.97, inner.length + 0.012)
        top = d * max(tri * lerp(1.02, 0.97, wall), inner.length * 1.02) + V(0, 0, height)
        if v < 0.25:
            p = inner.lerp(foot, v / 0.25)
        else:
            t = (v - 0.25) / 0.75
            p = foot.lerp(top, t) + d * (0.008 * math.sin(math.pi * t))
        return p + d * lift + V(0, 0.004, z0 - 0.006)

    b.grid("HatBrim", lambda u, v: brim(u * TAU, v), 120, 12, felt, closed=True, solid=0.006)
    w = lace / 0.1
    b.grid("HatLace", lambda u, v: brim(u * TAU, lerp(1 - w * 1.3, 1.0, v), 0.004), 120, 2, trim, closed=True, solid=0.003)
    if plume is not None:
        pts = [brim(i / 60 * TAU, 1.0, -0.002) for i in range(61)]
        b.tube("HatPlume", pts, 0.009, plume, n=10, m=180, up=(0, 0, 1), shape=lambda a, t: 1 + 0.2 * math.sin(t * 500 + a * 2))
    if cockade is not None:
        a = 0.95
        p = brim(a, 0.6, 0.012)
        n = V(math.sin(a), -math.cos(a), 0.1).normalized()
        b.ellipsoid("Cockade", p, (0.028, 0.028, 0.008), cockade, rot=facing(n), n=24, m=8, deform=lambda q: 1 + 0.08 * math.sin(math.atan2(q.y, q.x) * 12))
        g.button(b, pal, "CockadeBtn", p + n * 0.009, n, 0.008)


def feather(b, name, base, direction, length, mat, droop=(0, 0.05, -0.03)):
    base, d, dr = V(base), V(direction), V(droop)
    pts = [base + d * length * t + dr * t * t for t in (0, 0.25, 0.5, 0.75, 1)]
    b.tube(name, pts, lambda t: (0.004 + 0.024 * math.sin(math.pi * min(1, t * 0.95 + 0.03)) ** 0.7, 0.004 + 0.012 * math.sin(math.pi * t)), mat, n=14, m=40,
           up=(1, 0, 0), shape=lambda a, t: 1 + 0.12 * math.sin(t * 120 + a * 3))


def mirliton(b, pal, felt, wing, trim, plume):
    """Tall winged hussar cap."""
    def body(u, v, lift=0.0):
        a = u * TAU
        r = lerp(1.0, 0.72, v)
        return V((0.092 * r + lift) * math.sin(a), 0.004 - (0.11 * r + lift) * math.cos(a), lerp(0.04, 0.27, v))
    b.grid("CapBody", body, 48, 12, felt, closed=True, cap1=True)
    # The wing spirals around the cap.
    def flap(u, v):
        a = lerp(0.3, 0.3 + TAU * 1.1, u)
        lo = lerp(0.02, 0.55, u)
        return body(a / TAU, lerp(lo, lo + lerp(0.5, 0.25, u), v), 0.005 + 0.004 * u)
    b.grid("CapWing", flap, 64, 6, wing, solid=0.004)
    b.tube("CapWingEdge", [flap(i / 40, 1.0) for i in range(41)], 0.004, trim, n=6, m=80, up=(0, 0, 1))
    b.grid("CapTop", lambda u, v: body(u, lerp(0.95, 1.0, v), 0.004), 48, 1, trim, closed=True)
    b.tube("CapCord", [body(0.1, 0.2, 0.012), V(0.11, 0.0, 0.0), V(0.1, 0.05, -0.06), body(0.4, 0.15, 0.012)], 0.004, trim, n=6, m=20)
    feather(b, "CapPlume", (0.0, -0.1, 0.14), (0, 0.1, 1), 0.2, plume, (0, 0.03, 0))


# ---- Legs -------------------------------------------------------------------

def booted_legs(b, pal, stance, crouch=0.0, top=0.40):
    half, ry, ly = stance
    for s, fy in ((-1, ry), (1, ly)):
        hip = V(s * 0.092, 0.01, 0.98 - crouch)
        knee = V(s * lerp(0.092, half, 0.6), fy * 0.6 - 0.01 - 1.6 * crouch, 0.53 - 0.4 * crouch)
        calf = V(s * lerp(0.092, half, 0.8), fy * 0.8 + 0.012 - crouch, 0.38 - 0.2 * crouch)
        ankle = V(s * half, fy + 0.01, 0.08)
        leg(b, pal, s, [hip, knee, calf, ankle], top)
        g._shoe(b, pal, s, ankle)


def leg(b, pal, s, pts, top=0.40):
    path = spline(pts, 61)

    def rad(t0, t1, extra=0.0, flare=0.0):
        def r(t):
            w, dp = profile(g.LEG, lerp(t0, t1, t))
            e = extra + flare * (1 - t) ** 6
            return (w + e, dp + e)
        return r
    i = int(top * 60)
    b.tube(f"Breeches{s}", path[: i + 8], rad(0, (i + 7) / 60), pal.straw, n=28, m=30)
    wr = lambda a, t: 1 + 0.04 * math.sin(t * 55 + a) * smooth(0.7, 1, t)  # noqa: E731
    b.tube(f"Boot{s}", path[i:], rad(top, 1.0, 0.008, 0.012), pal.black, n=28, m=36, shape=wr)


# ---- Props ------------------------------------------------------------------

def frame_along(origin, axis, roll=0.0):
    axis = V(axis).normalized()
    R = V(0, 0, 1).rotation_difference(axis).to_matrix().to_4x4() @ Matrix.Rotation(math.radians(roll), 4, "Z")
    return Matrix.Translation(V(origin)) @ R


def sword(b, pal, grip, axis, length=0.8, curve=0.0, roll=0.0):
    """Drawn sword; the hand closes at `grip` and the blade runs along `axis`."""
    M = frame_along(grip, axis, roll)
    R = M.to_3x3()
    P = lambda x, y, z: M @ V(x, y, z)  # noqa: E731
    b.tube("SwordGrip", [P(0, 0, -0.06), P(0, 0, 0.06)], 0.016, pal.black, n=12, m=4)
    b.ellipsoid("SwordPommel", P(0, 0, -0.075), 0.024, pal.brass)
    b.tube("SwordGuard", [P(0, -0.07, 0.065), P(0, 0.07, 0.065)], 0.009, pal.brass, n=10, m=4)
    b.tube("SwordBow", [P(0, 0.07, 0.065), P(0, 0.075, -0.02), P(0, 0.0, -0.075)], 0.007, pal.brass, n=8, m=12, up=R @ V(1, 0, 0))
    pts = [P(0, -curve * t * t, 0.065 + length * t) for t in (0, 0.25, 0.5, 0.75, 1)]
    b.tube("SwordBlade", pts, lambda t: (lerp(0.02, 0.004, t ** 3), 0.004), pal.steel, n=8, m=20, up=R @ V(1, 0, 0))


def scabbard(b, pal, top=(0.225, -0.10, 1.05), axis=(0.12, 0.55, -0.83), length=0.8, hilt=True):
    top, axis = V(top), V(axis).normalized()
    b.tube("Scabbard", [top, top + axis * length], lambda t: (lerp(0.024, 0.014, t), 0.012), pal.black, n=12, m=10, up=(1, 0, 0))
    b.tube("Chape", [top + axis * (length - 0.1), top + axis * (length + 0.01)], lambda t: (lerp(0.017, 0.006, t), 0.013), pal.brass, n=12, m=4, up=(1, 0, 0))
    b.tube("Locket", [top, top + axis * 0.06], (0.026, 0.014), pal.brass, n=12, m=2, up=(1, 0, 0))
    if hilt:
        b.tube("Hilt", [top, top - axis * 0.11], 0.014, pal.brass, n=12, m=4)
        b.ellipsoid("Pommel", top - axis * 0.12, 0.02, pal.brass)
        fwd = axis.cross(V(1, 0, 0)).normalized()
        if fwd.y > 0:
            fwd = -fwd
        b.tube("KnuckleBow", [top - axis * 0.11, top - axis * 0.07 + fwd * 0.05, top - axis * 0.01 + fwd * 0.045, top], 0.005, pal.brass, n=8, m=16, up=(1, 0, 0))


def star(b, name, c, n, r, mat, points=8):
    R = facing(n)
    c = V(c)

    def fn(u, v):
        a = u * TAU
        k = abs(((u * points) % 1) * 2 - 1)
        rr = r * lerp(0.45, 1.0, k) * (1 - v * 0.95)
        return c + R @ V(rr * math.cos(a), rr * math.sin(a), 0.012 * v)
    b.grid(name, fn, points * 8, 3, mat, closed=True, cap1=True, smooth_shade=False)


def epaulette(b, pal, s, mat):
    c = V(s * 0.222, 0.008, 1.474)
    R = Matrix.Rotation(s * 0.4, 3, "Y")
    b.ellipsoid(f"Epaulette{s}", c, (0.07, 0.058, 0.012), mat, rot=R)
    for i in range(25):
        a = lerp(-1.8, 1.8, i / 24)
        p = c + R @ V(s * 0.066 * math.cos(a), 0.056 * math.sin(a), 0)
        o = V(s * 0.014 * math.cos(a), 0.012 * math.sin(a), 0)
        b.tube(f"Fringe{s}_{i}", [p, p + o + V(0, 0, -0.015), p + o * 1.2 + V(0, 0, -0.055)], 0.0055, mat, n=6, m=4)


def shot_pile(b, mat, c, r=0.062, n=3):
    c = V(c)
    for layer in range(n):
        k = n - layer
        for i in range(k):
            for j in range(k):
                off = V((i - (k - 1) / 2) * 2 * r, (j - (k - 1) / 2) * 2 * r, r + layer * r * 1.414)
                b.ellipsoid(f"Shot{layer}{i}{j}", c + off, r, mat, n=20, m=12)


def plinth(b, pal, scale=1.0):
    start = len(b.objects)
    g._base(b, pal)
    if scale != 1.0:
        transform(b, start, Matrix.Diagonal((scale, scale, 1, 1)))


def brimmed_hat(b, crown_mat, band_mat, buckle=None, height=0.13, taper=0.8, brim=0.19, z0=0.04, cock=0.0, round_top=0.0):
    """Round-brimmed hat. A tall tapered crown gives the Puritan capotain."""
    def crown(u, v, lift=0.0):
        a = u * TAU
        q = max(0.0, (v - 0.5) / 0.5)
        r = lerp(1.0, taper, v) * (1 - round_top * (1 - math.sqrt(max(0.0, 1 - q * q))))
        return V((0.093 * r + lift) * math.sin(a), 0.004 - (0.111 * r + lift) * math.cos(a), z0 + height * v)

    def rim(u, v):
        a = u * TAU
        inner = crown(u, 0)
        d = V(math.sin(a), -math.cos(a), 0)
        reach = brim - V(inner.x, inner.y - 0.004, 0).length
        # Optionally turn up a broad section of the left side.
        k = cock * max(0.0, math.cos((a - 1.75) * 0.9)) ** 4 if abs((a - 1.75 + math.pi) % TAU - math.pi) < 1.7 else 0.0
        bend = k * 1.9
        r = reach * v
        if bend < 1e-3:
            return inner + d * r + V(0, 0, -0.012 * v)
        R = reach / bend
        return inner + d * (R * math.sin(bend * v)) + V(0, 0, R * (1 - math.cos(bend * v)) - 0.012 * v * (1 - k))
    b.grid("HatCrown", crown, 48, 16, crown_mat, closed=True, cap1=True)
    b.grid("HatBrim", rim, 96, 10, crown_mat, closed=True, solid=0.007, flip=True)
    b.grid("HatBand", lambda u, v: crown(u, lerp(0.02, 0.03 / height + 0.02, v), 0.004), 48, 1, band_mat, closed=True)
    if buckle is not None:
        c = crown(0, 0.015 / height + 0.02, 0.008)
        b.box("HatBuckle", c, (0.04, 0.008, 0.036), buckle, 0.002)
        b.box("HatBuckleHole", c + V(0, -0.003, 0), (0.024, 0.006, 0.02), band_mat, 0.001)


def dragoon_cap(b, pal, shell, turban, crest, trim):
    """Leather dragoon helmet with a fur crest and front plate."""
    def dome(u, v, lift=0.0):
        a = u * TAU
        e = v * math.pi / 2 * 0.99
        r = math.cos(e) ** 0.7
        return V((0.095 + lift) * r * math.sin(a), 0.004 - (0.113 + lift) * r * math.cos(a), 0.04 + (0.13 + lift) * math.sin(e))
    b.grid("HelmShell", dome, 48, 16, shell, closed=True, cap1=True)
    b.grid("HelmTurban", lambda u, v: dome(u, v * 0.24, 0.008 + 0.003 * math.sin(v * 12 + u * 30)), 64, 10, turban, closed=True, solid=0.006)
    b.grid("HelmPeak", lambda u, v: dome(lerp(-0.17, 0.17, u), 0) + V(0, -0.065 * v * math.sin(math.pi * u) ** 0.7, -0.014 * v), 24, 4, shell, solid=0.006, flip=True)

    # Front plate, curved around the shell and rising to a rounded top.
    def plate(u, v, lift=0.0):
        t = 2 * u - 1
        a = t * 0.62 * (1 - 0.55 * v ** 2.5)
        z = 0.05 + 0.115 * v * (1 - 0.25 * t * t)
        r = 0.124 + lift - 0.012 * v
        return V(r * 0.86 * math.sin(a), 0.004 - r * math.cos(a), z)
    b.grid("HelmPlate", plate, 20, 12, trim, solid=0.005)
    star(b, "HelmStar", plate(0.5, 0.5, 0.002), (0, -1, 0.1), 0.024, pal.gold, 6)
    for s in (-1, 1):
        b.ellipsoid(f"HelmBoss{s}", dome(s * 0.25, 0.12, 0.014), (0.016, 0.016, 0.006), trim, rot=facing((s, 0, 0)))

    # A full fur crest from brow to nape.
    pts = [(0, -0.10, 0.15), (0, -0.06, 0.185), (0, 0.01, 0.198), (0, 0.08, 0.165), (0, 0.13, 0.08), (0, 0.15, -0.03), (0, 0.155, -0.12)]
    keys = [(0, 0.01), (0.12, 0.036), (0.35, 0.044), (0.6, 0.034), (0.85, 0.022), (1, 0.006)]
    b.tube("HelmCrest", pts, lambda t: (profile(keys, t)[0] * 0.8, profile(keys, t)[0]), crest, n=48, m=80, up=(0, -0.3, 1),
           shape=lambda a, t: 1 + 0.07 * math.sin(a * 12 + 1.5 * math.sin(t * 14)) + 0.03 * math.sin(t * 70 + a * 5))


def cannon(b, pal, c, turn, carriage, metal, scale=1.0, trail=0.7):
    """Small field gun; local -Y is the muzzle."""
    start = len(b.objects)
    keys = [(0, 0.015), (0.03, 0.035), (0.06, 0.02), (0.09, 0.085), (0.3, 0.08), (0.32, 0.072), (0.6, 0.062), (0.92, 0.052), (0.96, 0.066), (1, 0.064)]
    axis = V(0, -0.9, 0.08).normalized()
    b.tube("GunBarrel", [(0, 0.35, 0.42), (0, -0.55, 0.50)], lambda t: profile(keys, t)[0], metal, n=28, m=80)
    b.ellipsoid("GunBore", V(0, -0.55, 0.50) + axis * 0.002, (0.036, 0.036, 0.004), pal.dark, rot=facing(axis))
    b.tube("Trunnion", [(-0.15, -0.05, 0.45), (0.15, -0.05, 0.45)], 0.025, metal, n=12, m=2)
    for s in (-1, 1):
        b.box(f"GunCheek{s}", (s * 0.115, 0.05, 0.385), (0.05, 0.5, 0.13), carriage, 0.008)
        p0, p1 = V(s * 0.115, 0.25, 0.39), V(s * 0.09, trail, 0.05)
        d = p1 - p0
        b.box(f"GunTrail{s}", (p0 + p1) / 2, (0.05, 0.1, d.length + 0.06), carriage, 0.008, frame((1, 0, 0), d))
        b.box(f"GunStrap{s}", (s * 0.142, -0.05, 0.40), (0.008, 0.06, 0.12), pal.iron, 0.002)
        w = V(s * 0.24, -0.05, 0.31)
        ring = [w + V(0, 0.28 * math.cos(i / 32 * TAU), 0.28 * math.sin(i / 32 * TAU)) for i in range(33)]
        b.tube(f"Wheel{s}", ring, (0.025, 0.025), carriage, n=8, m=64, up=(1, 0, 0))
        b.tube(f"Tyre{s}", [w + (p - w) * 1.08 for p in ring], (0.008, 0.028), pal.iron, n=8, m=64, up=(1, 0, 0))
        for i in range(12):
            a = i / 12 * TAU
            b.tube(f"Spoke{s}{i}", [w, w + V(0, 0.28 * math.cos(a), 0.28 * math.sin(a))], 0.013, carriage, n=6, m=2)
        b.tube(f"Hub{s}", [w - V(0.06, 0, 0), w + V(0.06, 0, 0)], 0.05, carriage, n=14, m=2)
        b.ellipsoid(f"HubCap{s}", w + V(s * 0.062, 0, 0), (0.03, 0.03, 0.01), pal.iron, rot=facing((s, 0, 0)))
    b.box("Axle", (0, -0.05, 0.31), (0.48, 0.07, 0.07), carriage, 0.006)
    b.box("Transom", (0, trail - 0.06, 0.10), (0.2, 0.08, 0.07), carriage, 0.006)
    transform(b, start, Matrix.Translation(V(c)) @ Matrix.Rotation(math.radians(turn), 4, "Z") @ Matrix.Scale(scale, 4))


def closed_coat(b, name, mat, hem=0.7, flare=0.08, off=0.016, opening=0.0, folds=0.01, count=12):
    """A garment closed down the front: hunting shirt, cassock, greatcoat."""
    def fn(a, z, extra=0.0):
        if z >= 1.08:
            return g.torso(a, z, off + extra)
        t = (1.08 - z) / max(0.01, 1.08 - hem)
        w, f, bk = profile(g.TORSO, 1.08)
        hip = 0.025 * smooth(0.0, 0.18, 1.08 - z)
        fold = folds * t ** 0.8 * (math.sin(a * count + 0.5 * t) + 0.4 * math.sin(a * (count * 2 + 1) + 2))
        e = off + extra + flare * t + hip + fold
        s, c = math.sin(a), math.cos(a)
        return V((w + e) * math.copysign(abs(s) ** 0.9, s), -((f if c > 0 else bk) + e) * math.copysign(abs(c) ** 0.9, c), z)

    def grid(u, v):
        z = lerp(hem, 1.42, v / 0.75) if v < 0.75 else lerp(1.42, 1.53, (v - 0.75) / 0.25)
        return fn(lerp(opening, TAU - opening, u), z)
    b.grid(name, grid, 160, 80, mat, closed=opening == 0, solid=0.008)
    return fn


def fringe(b, name, pts, mat, length=0.05, out=0.01, width=0.005):
    """Flat-cut strips hanging from a hem."""
    for i, p in enumerate(pts):
        p = V(p)
        o = V(p.x, p.y, 0).normalized()
        L = length * (0.85 + 0.15 * math.sin(i * 2.1))
        b.tube(f"{name}{i}", [p - o * 0.004 + V(0, 0, 0.006), p + o * out * 0.6 - V(0, 0, L * 0.4), p + o * out - V(0, 0, L)],
               (width, 0.0025), mat, n=6, m=3, up=o)


def trousers(b, pal, stance, crouch, mat):
    """Loose one-piece overalls falling over the shoe."""
    half, ry, ly = stance
    keys = [(0, 0.095, 0.1), (0.25, 0.088, 0.094), (0.5, 0.068, 0.074), (0.7, 0.064, 0.07), (1.0, 0.056, 0.062)]
    for s, fy in ((-1, ry), (1, ly)):
        hip = V(s * 0.092, 0.01, 0.98 - crouch)
        knee = V(s * lerp(0.092, half, 0.6), fy * 0.6 - 0.01 - 1.6 * crouch, 0.53 - 0.4 * crouch)
        calf = V(s * lerp(0.092, half, 0.8), fy * 0.8 + 0.012 - crouch, 0.38 - 0.2 * crouch)
        ankle = V(s * half, fy + 0.01, 0.08)
        wr = lambda a, t: 1 + 0.04 * math.sin(t * 50 + 2 * math.sin(a)) * (gauss(t, 0.5, 0.1) + smooth(0.8, 1, t))  # noqa: E731
        b.tube(f"Trouser{s}", [hip, knee, calf, ankle - V(0, 0, 0.01)], lambda t: profile(keys, t), mat, n=28, m=50, shape=wr)
        g._shoe(b, pal, s, ankle)
