"""Head, hair, and the Prussian-pattern mitre cap. Local origin sits between the eyes; -Y is forward."""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
from mathutils import Matrix

from meshkit import TAU, V, facing, gauss, image_from_array, lerp, profile, smooth
from materials import srgb
from moods import Face

# z, half-width, front depth, back depth
SKULL = [
    (-0.122, 0.012, 0.070, -0.050),
    (-0.116, 0.030, 0.086, -0.020),
    (-0.104, 0.046, 0.094, 0.020),
    (-0.088, 0.057, 0.095, 0.045),
    (-0.068, 0.064, 0.096, 0.062),
    (-0.045, 0.069, 0.096, 0.074),
    (-0.020, 0.073, 0.095, 0.086),
    (0.005, 0.075, 0.094, 0.094),
    (0.035, 0.077, 0.095, 0.098),
    (0.065, 0.074, 0.088, 0.094),
    (0.092, 0.060, 0.068, 0.076),
    (0.110, 0.036, 0.040, 0.046),
    (0.118, 0.004, 0.004, 0.006),
]


MOUTH_Z = -0.066
F = Face()  # expression of the head being built


@dataclass(frozen=True)
class Look:
    """Fixed features of one character's head."""
    skin: str = "#b07a5e"
    moustache: float = 1.0  # 0 for none
    beard: float = 1.0  # stubble shading
    nose: float = 1.0
    brow: float = 1.0
    jaw: float = 1.0  # width of the lower face
    age: float = 0.0
    soft: float = 0.0  # softer, more feminine modelling
    hair: str = "rolls"  # rolls | updo | loose
    hat: object = None  # callable(b, pal); None keeps the mitre
    queue: bool = True  # False when the figure drapes its own queue
    whiskers: float = 0.0  # length of a full beard; 0 for none
    chops: bool = False  # mutton-chop side whiskers
    relative: bool = False  # derive cheek and stubble tones from the skin colour


L = Look()


def side_i(x):
    return 0 if x < 0 else 1


def mouth_curve(x):
    """Height of the closed mouth line at x."""
    t = max(-1.0, min(1.0, x / F.mouth_w))
    return MOUTH_Z + F.corner[side_i(x)] * abs(t) ** 1.6


def mouth_edges(x):
    t = min(1.0, abs(x) / F.mouth_w)
    o = max(0.0, 1 - t * t) ** F.round_mouth
    c = mouth_curve(x)
    return c + F.gape * 0.25 * o, c - F.gape * 0.75 * o


def jaw(p):
    """Drop the lower face when the mouth opens."""
    if F.gape <= 0:
        return p
    k = smooth(MOUTH_Z + 0.004, MOUTH_Z - 0.012, p.z) * smooth(0.04, -0.05, p.y)
    return V(p.x, p.y + 0.15 * F.gape * k, p.z - 0.4 * F.gape * k)


def mouth_dist(x, z):
    """Approximate signed distance outside the open mouth (negative inside)."""
    top, bot = mouth_edges(x)
    ax = abs(x)
    if ax >= F.mouth_w:
        return math.hypot(ax - F.mouth_w, z - top)
    return max(z - top, bot - z, (ax - F.mouth_w) * 0.6)


def sculpt(x, z, hollow=True):
    """Forward displacement of the face in metres."""
    ax = abs(x)
    i = side_i(x)
    d = 0.0
    # brow ridge and glabella
    shift = lerp(F.brow_in[i], F.brow_out[i], min(1, ax / 0.05)) * 0.5
    d += 0.0065 * (1 - 0.6 * L.soft) * gauss(z, 0.017 + shift - 0.004 * (ax / 0.05), 0.009) * gauss(ax, 0.028, 0.026)
    d += (0.003 * (1 - L.soft) + F.brow_pinch * 0.6) * gauss(ax, 0, 0.012) * gauss(z, 0.012, 0.01)
    d -= F.brow_pinch * 0.5 * gauss(ax, 0.006, 0.0025) * gauss(z, 0.016, 0.008)
    # eye sockets
    d -= 0.0125 * (1 - 0.35 * L.soft) * gauss(ax, 0.032, 0.015) * gauss(z, 0.0, 0.0105 + 0.006 * max(0, F.lid_up[i] - 0.24))
    # nose bridge and tip
    if -0.06 < z < 0.03:
        t = smooth(0.018, -0.036, z)
        height = L.nose * lerp(0.004, 0.027, t ** 1.1) * (1 - smooth(-0.036, -0.047, z))
        width = lerp(0.0075, 0.0115, t) * (0.5 + 0.5 * L.nose)
        d += height * math.exp(-((ax / width) ** 2))
        d += 0.012 * L.nose * gauss(ax, 0.0135 * (0.5 + 0.5 * L.nose), 0.0065) * gauss(z, -0.037, 0.0065)
    # cheekbones and cheeks
    lift = F.cheek[i]
    d += (0.006 * (1 - 0.6 * L.soft) + 0.004 * lift) * gauss(ax, 0.047 - 0.006 * lift, 0.016) * gauss(z, -0.022 - 0.008 * lift, 0.013)
    d -= 0.004 * (1 - L.soft + L.age) * gauss(ax, 0.045, 0.014) * gauss(z, -0.058, 0.016)
    if L.age:
        # Nasolabial folds and bags under the eyes.
        fx = 0.02 + (-0.035 - z) * 0.4
        d -= 0.003 * L.age * gauss(ax, fx, 0.003) * gauss(z, -0.055, 0.018)
        d += 0.0025 * L.age * gauss(ax, 0.033, 0.012) * gauss(z, -0.016, 0.004)
    if L.soft:
        d += 0.003 * L.soft * gauss(ax, 0.04, 0.018) * gauss(z, -0.035, 0.018)
    # muzzle, mouth line, chin
    d += 0.005 * gauss(ax, 0, 0.03) * gauss(z, -0.064, 0.016)
    mz = mouth_curve(x)
    if F.gape > 0:
        if ax < F.mouth_w + 0.015 and abs(z - MOUTH_Z) < 0.06:
            q = mouth_dist(x, z)
            d += 0.0015 * gauss(q, 0.004, 0.005)  # lips
            if hollow:
                d -= 0.03 * smooth(0.0005, -0.004, q)
    else:
        d -= 0.004 * gauss(ax, 0, F.mouth_w) * gauss(z, mz, 0.0022)
    d -= 0.004 * (1 - 0.5 * L.soft) * gauss(ax, 0, 0.02) * gauss(z, -0.083 - F.gape * 0.5, 0.005)
    d += 0.008 * (1 - 0.5 * L.soft) * gauss(ax, 0, 0.022) * gauss(z, -0.101, 0.012)
    return d


def head_point(a, z, detail=3, inflate=0.0, hollow=True):
    """a = 0 is straight ahead; positive a turns toward +X."""
    w, f, b = profile(SKULL, z)
    if L.jaw != 1.0:
        w *= lerp(1.0, L.jaw, smooth(-0.02, -0.09, z))
    s, c = math.sin(a), math.cos(a)
    # Squarer front than a pure ellipse.
    ex = math.copysign(abs(s) ** (0.85 + 0.15 * L.soft), s)
    x = w * ex
    mid = (b - f) / 2
    half = (b + f) / 2
    ey = math.copysign(abs(c) ** (0.7 + 0.2 * L.soft if c > 0 else 0.95), c)
    y = mid - half * ey
    if c > 0 and detail >= 2:
        k = 1.0 if detail >= 3 else 0.6
        y -= sculpt(x, z, hollow) * smooth(0.0, 0.5, c) * k
    if inflate:
        n = V(x, y - mid, (z - 0.0) * 0.8)
        if n.length > 1e-6:
            n.normalize()
        return V(x, y, z) + n * inflate
    return V(x, y, z)


def front_y(x, z, detail=3, hollow=True):
    w, _, _ = profile(SKULL, z)
    if L.jaw != 1.0:
        w *= lerp(1.0, L.jaw, smooth(-0.02, -0.09, z))
    s = min(0.999, (abs(x) / w) ** (1 / (0.85 + 0.15 * L.soft)))
    return head_point(math.copysign(math.asin(s), x), z, detail, hollow=hollow).y


def on_face(x, z, d, lift=0.0):
    return jaw(V(x, front_y(x, z, d) - lift, z))


def _base_tone():
    base = np.array(srgb(L.skin))
    if F.flush > 0:
        return base + (np.array(srgb("#b0604a")) - base) * 0.45 * F.flush
    return base + (np.array(srgb("#b8a898")) - base) * 0.6 * -F.flush


def _tone(p):
    base = _base_tone()
    ruddy = np.array(srgb("#b0604c"))
    shade = np.array(srgb("#8f6a5a"))
    if L.relative:
        ruddy = base * np.array((1.08, 0.72, 0.68))
        shade = base * np.array((0.62, 0.62, 0.66))
    ax = abs(p.x)
    front = smooth(0.0, -0.05, p.y)
    r = front * (0.7 * gauss(ax, 0.042, 0.018) * gauss(p.z, -0.03, 0.016) + 0.7 * gauss(ax, 0, 0.014) * gauss(p.z, -0.034, 0.012))
    r = max(0.0, r * (1 + 0.7 * F.flush))
    beard = front * smooth(-0.04, -0.06, p.z) * 0.55 * L.beard
    sock = front * 0.5 * (1 - 0.7 * L.soft) * gauss(ax, 0.032, 0.016) * gauss(p.z, 0.002, 0.01)
    c = base + (ruddy - base) * min(1, r)
    c = c + (shade - c) * min(1, beard + sock)
    return (*c, 1.0)


def build_head(b, pal, face=Face(), cap_tilt=0.0, look=Look()):
    global F, L
    F, L = face, look
    if F.flush or L.skin != Look.skin:
        pal.tint(pal.skin_plain, tuple(float(c) for c in _base_tone()))
    d = b.detail
    z0, z1 = SKULL[0][0], SKULL[-1][0]
    nu, nv = (160, 150) if d >= 3 else (b.res(80), b.res(70))

    def fn(u, v):
        # Concentrate columns on the face.
        t = (u - 0.5) * 2
        a = math.pi * (0.55 * t + 0.45 * t ** 3) if d >= 3 else t * math.pi
        return head_point(a, lerp(z0, z1, v), d)

    head = b.grid("Head", fn, nu, nv, pal.skin, closed=True, cap0=True, cap1=True, subsurf=0 if d >= 3 else 1)
    if d >= 3:
        attr = head.data.color_attributes.new("tone", "FLOAT_COLOR", "POINT")
        cols = []
        for v in head.data.vertices:
            cols.extend(_tone(v.co))
        attr.data.foreach_set("color", cols)
    if F.gape > 0:
        for v in head.data.vertices:
            v.co = jaw(v.co.copy())

    b.tube("Neck", [(0, 0.012, -0.21), (0, 0.012, -0.13), (0, 0.015, -0.05)], lambda t: (0.056 - 0.01 * L.soft, 0.058 - 0.01 * L.soft), pal.skin_plain, n=24, m=8)

    for s in (-1, 1):
        b.ellipsoid(f"Ear{s}", (s * 0.074, 0.012, -0.018), (0.009, 0.017, 0.03), pal.skin_plain, rot=Matrix.Rotation(-s * 0.3, 3, "Z"))

    if d >= 2:
        _face(b, pal)
    _hair(b, pal)
    if L.whiskers or L.chops:
        _whiskers(b, pal)
    start = len(b.objects)
    (L.hat or build_mitre)(b, pal)
    if cap_tilt:
        M = Matrix.Translation((0, 0, CAP_Z)) @ Matrix.Rotation(math.radians(cap_tilt), 4, "Y") @ Matrix.Translation((0, 0, -CAP_Z))
        for obj in b.objects[start:]:
            obj.data.transform(M)


def _face(b, pal):
    d = b.detail
    look = Matrix.Rotation(F.gaze[0], 3, "Z") @ Matrix.Rotation(-F.gaze[1], 3, "X")
    for s in (-1, 1):
        i = side_i(s)
        ex, ez = s * 0.032, 0.0
        wide = max(0.0, F.lid_up[i] - 0.24)
        ey = front_y(ex, ez, d) + 0.0075 - 0.006 * wide
        c = V(ex, ey, ez)
        R = 0.0125 + 0.003 * wide
        b.ellipsoid(f"Eye{s}", c, R, pal.eye, n=24, m=16)
        ir = 0.0062 * F.iris
        b.ellipsoid(f"Iris{s}", c + look @ V(0, -(R - 0.0013), 0), (ir, 0.0022, ir), pal.iris, rot=look, n=16, m=8)
        b.ellipsoid(f"Pupil{s}", c + look @ V(0, -(R + 0.0003), 0), (0.0028 * F.iris, 0.001, 0.0028 * F.iris), pal.dark, rot=look, n=12, m=6)

        # Lids: shells over the eyeball.
        def lid_pt(az, el, c=c, r=R + 0.0011):
            return c + V(math.sin(az) * math.cos(el) * r, -math.cos(az) * math.cos(el) * r, math.sin(el) * r)

        almond = min(1.0, wide * 4)

        def pinch(az, k=almond):
            # Wide eyes narrow toward the corners so they keep an almond shape.
            return lerp(1.0, 0.12 + 0.88 * max(0.0, 1 - (az / 1.25) ** 2) ** 0.6, k)

        def upper(az, s=s, i=i):
            return (F.lid_up[i] + F.lid_tilt * s * az) * pinch(az)

        b.grid(f"LidUp{s}", lambda u, v: lid_pt(lerp(-1.5, 1.5, u), lerp(upper(lerp(-1.5, 1.5, u)), 1.45, v)), 24, 10, pal.skin_plain, solid=0.0012)
        b.grid(f"LidLo{s}", lambda u, v, i=i: lid_pt(lerp(-1.5, 1.5, u), lerp(-1.45, F.lid_lo[i] * pinch(lerp(-1.5, 1.5, u)), v)), 24, 10, pal.skin_plain, solid=0.0012)
        lash = [lid_pt(a, upper(a), r=R + 0.0016) for a in (-1.1, -0.55, 0, 0.55, 1.1)]
        b.tube(f"Lash{s}", lash, 0.0011 + 0.0006 * L.soft, pal.tache, n=6, m=12, up=(0, 0, 1))

        brow = []
        for k in range(6):
            t = k / 5
            x = s * lerp(0.012 - F.brow_pinch, 0.053, t)
            z = 0.0135 + 0.004 * t + F.brow_arch * math.sin(t * 3.0) + lerp(F.brow_in[i], F.brow_out[i], t)
            z = min(z, CAP_Z - 0.005)
            # Keep the brow proud of the socket and the lid.
            y = front_y(x, z, d) - 0.002
            if abs(x - ex) < R and z < R:
                y = min(y, ey - math.sqrt(max(0, R * R - (x - ex) ** 2 - z * z)) - 0.004)
            brow.append((x, y, z))
        b.tube(f"Brow{s}", brow, lambda t: (lerp(0.0048, 0.002, t) * L.brow, 0.0026 * (0.5 + 0.5 * L.brow)), pal.tache, n=10, m=16)

        # Heavy grenadier moustache with upturned ends.
        tache = []
        for x, z, lift in ((0.0, -0.052, 0.002), (0.012, -0.053, 0.004), (0.024, -0.058, 0.005), (0.034, -0.062, 0.008), (0.043, -0.060, 0.014), (0.049, -0.053, 0.02)):
            zz = z + F.tache_lift[i] * (x / 0.049) ** 1.3 + F.gape * 0.25 * (1 - x / 0.06)
            if F.gape > 0 and x < F.mouth_w + 0.006:
                zz = max(zz, mouth_edges(min(x, F.mouth_w))[0] + 0.0105)
            k = L.moustache
            if k != 1.0:
                x, lift = x * (0.4 + 0.6 * k), lift * (0.4 + 0.6 * k)
            tache.append((s * x, front_y(s * x, zz, d, False) - lift, zz))
        if L.moustache > 0:
            b.tube(f"Moustache{s}", tache, lambda t: ((0.0075 * (1 - t ** 2.2) + 0.0008) * (0.5 + 0.5 * L.moustache), 0.0055 * (1 - t) + 0.0008), pal.tache, n=12, m=24)
        if d >= 3:
            b.ellipsoid(f"Nostril{s}", (s * 0.008 * L.nose, front_y(s * 0.008 * L.nose, -0.043, d) + 0.001, -0.0435), (0.0035, 0.004, 0.0018), pal.dark, n=10, m=6)
    _mouth(b, pal)


def _mouth(b, pal):
    d = b.detail
    w = F.mouth_w
    xs = [lerp(-w, w, k / 12) for k in range(13)]
    taper = lambda t: math.sin(math.pi * (0.08 + 0.84 * t)) ** 0.6  # noqa: E731
    if F.gape <= 0:
        b.tube("MouthLine", [on_face(x, mouth_curve(x), d, 0.0006) for x in xs], lambda t: 0.0016 * taper(t), pal.mouth, n=8, m=24)
        b.tube("LowerLip", [on_face(x * 0.85, mouth_curve(x * 0.85) - 0.005, d, -0.0005) for x in xs], lambda t: ((0.0034 + 0.0012 * L.soft) * taper(t), 0.003), pal.lip, n=10, m=20)
        if L.moustache <= 0:
            if not L.soft:
                lip = np.array(srgb("#8a4a42")) * 0.5 + _base_tone() * 0.5
                pal.tint(pal.lip, tuple(float(c) for c in lip))
            b.tube("UpperLip", [on_face(x * 0.9, mouth_curve(x * 0.9) + 0.003, d, -0.0012) for x in xs], lambda t: ((0.0024 + 0.0012 * L.soft) * taper(t), 0.003), pal.lip, n=10, m=20)
        return

    def skin(x, z):
        return front_y(x, z, d, False)

    # Dark cavity set back inside the hollowed mouth.
    def cavity(u, v):
        x = lerp(-w, w, u) * 1.08
        top, bot = mouth_edges(max(-w * 0.97, min(w * 0.97, x)))
        z = lerp(bot - 0.004, top + 0.004, v)
        dome = math.sin(math.pi * u) * math.sin(math.pi * v)
        return jaw(V(x, skin(x, z) + 0.006 + 0.012 * dome, z))

    b.grid("MouthCavity", cavity, 24, 12, pal.mouth)

    # Lips: a low rim that rolls from the skin into the opening.
    def rim(e, sign, height):
        def fn(u, v):
            x = lerp(-w, w, u)
            edge = mouth_edges(x)[e]
            t = taper(u)
            h = height * t + 0.0006
            # v=0 tucked inside the mouth, v=1 feathered onto the skin.
            z = edge + sign * lerp(-0.0012, h, v)
            out = lerp(-0.005, 0.0003, smooth(0, 0.45, v)) + 0.0012 * t * math.sin(math.pi * v)
            return jaw(V(x, skin(x, z) - out, z))
        return fn

    lip = np.array(srgb("#7a403a")) * 0.55 + _base_tone() * 0.45
    pal.tint(pal.lip, tuple(float(c) for c in lip))
    b.grid("UpperLip", rim(0, 1, 0.0028), 32, 8, pal.lip)
    b.grid("LowerLip", rim(1, -1, 0.0045), 32, 8, pal.lip, flip=True)

    top0, bot0 = mouth_edges(0)
    arch0 = skin(0, MOUTH_Z) + 0.0045

    def arch(x):
        return max(arch0 + 12 * x * x, skin(x, MOUTH_Z) + 0.0035)

    if F.teeth > 0.4:
        bite = lerp(top0, bot0, 0.58)
        gap = (1 - F.teeth) * F.gape * 0.5
        rows = ((bite + gap, top0 + 0.006, 1), (bite - gap, bot0 - 0.006, -1))
    else:
        rows = ((top0 - F.teeth * F.gape, top0 + 0.006, 1),) if F.teeth > 0 else ()
        b.ellipsoid("Tongue", jaw(V(0, arch0 + 0.009, bot0 + 0.004)), (w * 0.55, 0.008, 0.006), pal.tongue)
    for tip, root, sign in rows:
        x0 = 0.0
        for k, tw in enumerate((0.0075, 0.0062, 0.0068, 0.0062, 0.006)):
            for s in (-1, 1):
                def tooth(u, v, x0=x0, tw=tw, s=s):
                    x = s * (x0 + lerp(0.00006, tw - 0.00006, u))
                    top, bot = mouth_edges(x)
                    edge = tip + (mouth_curve(x) - MOUTH_Z) * 0.8 + sign * 0.0007 * abs(2 * u - 1) ** 3
                    z = lerp(edge, root, v)
                    z = min(top + 0.004, max(bot - 0.004, z))
                    return jaw(V(x, arch(x) - 0.0005 * math.sin(math.pi * u) + (0.001 if sign < 0 else 0), z))
                b.grid(f"Tooth{sign}_{s}_{k}", tooth, 4, 3, pal.teeth, flip=(s * sign) < 0)
            x0 += tw
            if x0 > w * 0.85:
                break


def _whiskers(b, pal):
    d = b.detail

    def edge(a):
        # Upper line of the beard from the chin to the sideburn.
        return profile([(0, -0.082), (0.3, -0.078), (0.5, -0.052), (0.8, -0.04), (1.2, -0.02), (1.4, 0.02)], abs(a))[0]

    def pt(a, v, lift=0.0):
        top = edge(a)
        z = lerp(top, -0.112, v)
        front = max(0.0, math.cos(a)) ** 1.5
        thick = 0.002 + 0.011 * smooth(0, 0.35, v) * (0.6 + 0.5 * front) + lift
        p = head_point(a, z, d, inflate=thick)
        # Keep the lower beard broad so it ends in a rounded edge.
        wide = head_point(a, min(top, -0.08), d, inflate=thick)
        k = smooth(0.4, 1.0, v) * min(1.0, L.whiskers / 0.05)
        p.x = lerp(p.x, wide.x * 0.85, k)
        p.y = lerp(p.y, wide.y, k * 0.7)
        drop = L.whiskers * v ** 1.6 * (0.2 + 0.8 * front)
        p.z -= drop
        p.y -= 0.2 * drop * front
        return jaw(p)

    if L.whiskers:
        b.grid("Beard", lambda u, v: pt(lerp(-1.4, 1.4, u), v), 80, 16, pal.tache, solid=0.006, flip=True)
        chin = pt(0, 1.0)
        b.ellipsoid("BeardChin", V(0, chin.y + 0.03, chin.z + 0.018 + L.whiskers * 0.3), (0.045, 0.032, 0.022 + L.whiskers * 0.35), pal.tache)
        for i in range(46):
            a = lerp(-1.3, 1.3, i / 45)
            e = 0.9 + 0.12 * math.sin(i * 2.7)
            pts = [pt(a, t, 0.002) for t in (0.12, 0.4, 0.7, e)]
            b.tube(f"BeardLock{i}", pts, lambda t: lerp(0.006, 0.002, t), pal.tache, n=6, m=8, up=(math.sin(a), -math.cos(a), 0))
    if L.chops:
        for s in (-1, 1):
            def chop(u, v, lift=0.0, s=s):
                a = s * lerp(0.62, 1.45, u)
                top = lerp(-0.062, 0.03, smooth(0.1, 0.85, u))
                low = lerp(-0.085, -0.1, math.sin(math.pi * min(1, u * 1.2 + 0.1)))
                body = math.sin(math.pi * (0.08 + 0.84 * u)) ** 0.7
                thick = 0.001 + 0.012 * body * smooth(0, 0.6, v) + lift
                p = head_point(a, lerp(top, low, v), d, inflate=thick)
                p.z -= 0.012 * body * v ** 2
                p.x += s * 0.006 * body * v
                return jaw(p)
            b.grid(f"Chop{s}", chop, 24, 12, pal.tache, solid=0.004, flip=s > 0)
            for i in range(16):
                u = lerp(0.05, 0.95, i / 15)
                a = s * lerp(0.62, 1.45, u)
                e = 0.95 + 0.1 * math.sin(i * 2.7)
                b.tube(f"ChopLock{s}{i}", [chop(u, t, 0.001) for t in (0.15, 0.45, 0.75, e)], lambda t: lerp(0.005, 0.002, t), pal.tache, n=6, m=8,
                       up=(math.sin(a), -math.cos(a), 0))


def _short_hair(b, pal, volume=1.0):
    """Close-cut hair over the whole scalp, fuller on top."""
    d = b.detail

    def low(a):
        side = abs((a + math.pi) % TAU - math.pi)
        recede = 0.018 * L.age * gauss(side, 0.55, 0.3) + 0.01 * L.age
        part = 0.012 * L.soft * gauss(a if a < math.pi else a - TAU, -0.3, 0.15)
        return profile([(0, 0.058), (0.5, 0.052), (0.9, 0.035), (1.25, 0.0), (1.38, -0.005), (1.55, 0.016), (1.95, 0.0), (2.3, -0.06), (3.2, -0.08)], side)[0] + recede * smooth(1.0, 0.6, side) + part

    def fn(u, v):
        a = u * TAU
        z = lerp(low(a), 0.118, v)
        k = smooth(0, 0.15, v)
        top = smooth(0.02, 0.09, z)
        wave = 0.002 * math.sin(a * 14 + v * 10) + 0.0008 * math.sin(a * 37 - v * 6)
        return head_point(a, z, d, inflate=0.0005 + k * (0.004 + 0.014 * top * volume) + k * volume * wave)
    b.grid("Hair", fn, 160, 36, pal.hair, closed=True, cap1=True)


def _hair(b, pal):
    d = b.detail
    if L.hair in ("short", "crop", "bun", "long"):
        _short_hair(b, pal, {"short": 1.0, "crop": 0.3}.get(L.hair, 0.8))
        if L.hair in ("bun", "long"):
            for s in (-1, 1):
                for j in range(3):
                    o = j * 0.012
                    path = [(-0.3 + s * 0.05, 0.075 + o), (s * 0.5, 0.062 + o), (s * 1.0, 0.04 + o), (s * 1.5, 0.025 + o), (s * 2.1, 0.015 + o), (s * 2.8, 0.005 + o)]
                    b.tube(f"Sweep{s}{j}", [head_point(a, min(z, 0.11), d, inflate=0.006) for a, z in path],
                           lambda t: (0.003 + 0.014 * math.sin(math.pi * t) ** 0.6, 0.003 + 0.008 * math.sin(math.pi * t)), pal.hair, n=14, m=30, up=(s, 0, 0.5))
        if L.hair == "bun":
            b.ellipsoid("Bun", (0, 0.115, 0.0), (0.045, 0.035, 0.042), pal.hair, n=32, m=20, deform=lambda q: 1 + 0.04 * math.sin(math.atan2(q.z, q.x) * 10 + q.y * 6))
        if L.hair == "long":
            def fall(a, v, lift=0.0, extra=0.0):
                back = max(0.0, -math.cos(a))
                top = head_point(a, 0.06, d, inflate=0.004)
                out = V(top.x, top.y, 0).normalized()
                r = 0.026 * smooth(0, 0.35, v) + 0.035 * smooth(0.6, 1, v) + 0.004 * math.sin(v * 9 + a * 3) * v + lift
                return V(top.x, top.y + 0.035 * v, lerp(0.06, -0.19 - 0.05 * back - extra, v)) + out * r
            b.grid("HairFall", lambda u, v: fall(lerp(1.3, TAU - 1.3, u), v * 0.95, 0.004 * math.sin(u * 70 + v * 6)), 120, 20, pal.hair, solid=0.012, flip=True)
            for i in range(26):
                a = lerp(1.25, TAU - 1.25, i / 25)
                pts = [fall(a + 0.08 * math.sin(t * 5 + i * 1.7), t, 0.006, 0.015 * math.sin(i * 2.4)) for t in (0, 0.2, 0.4, 0.6, 0.8, 1)]
                b.tube(f"Lock{i}", pts, lambda t: (0.004 + 0.018 * math.sin(math.pi * (0.1 + 0.85 * t)), 0.003 + 0.01 * math.sin(math.pi * (0.1 + 0.85 * t))), pal.hair, n=10, m=20, up=(math.sin(a), -math.cos(a), 0))
        return

    def cap(u, v):
        a = lerp(1.25, TAU - 1.25, u)
        side = min(a, TAU - a)
        low = profile([(1.25, 0.0), (1.4, -0.004), (1.6, 0.014), (1.95, 0.0), (2.3, -0.06), (3.2, -0.075)], side)[0]
        z = lerp(low, 0.075, v)
        edge = smooth(0, 0.15, v) * smooth(0, 0.06, u) * smooth(1, 0.94, u)
        return head_point(a, z, d, inflate=0.0005 + 0.006 * edge)

    b.grid("Hair", cap, b.res(60), b.res(24), pal.hair, solid=0.003)
    if L.hat is not None:
        # Hair over the forehead and crown, seen under open hats.
        def top(u, v):
            a = u * TAU
            front = max(0.0, math.cos(a))
            low = lerp(-0.004, 0.048 - 0.012 * L.soft + 0.012 * L.age, front ** 1.5)
            z = lerp(low, 0.117, v)
            return head_point(a, z, d, inflate=0.001 + 0.006 * smooth(0, 0.2, v))
        b.grid("HairTop", top, 64, 20, pal.hair, closed=True, cap1=True)
    if L.hair == "loose":
        # Shoulder-length hair in overlapping locks, tucked close at the temples.
        def lock(a, v, lift=0.0, extra=0.0):
            back = max(0.0, -math.cos(a))
            low = lerp(-0.062, -0.115, back ** 0.7) - extra
            top = head_point(a, 0.045, d, inflate=0.004)
            out = V(top.x, top.y - 0.005, 0).normalized()
            swell = 0.016 * math.sin(math.pi * min(1.0, v * 1.05)) ** 0.8 * (0.8 + 0.4 * back)
            return V(top.x, top.y + 0.012 * v, lerp(0.045, low, v)) + out * (swell + lift - 0.004 * v ** 4)
        b.grid("HairFall", lambda u, v: lock(lerp(1.6, TAU - 1.6, u), v * 0.92, -0.002), 60, 12, pal.hair, solid=0.006, flip=True)
        n = 30
        for i in range(n):
            a = lerp(1.55, TAU - 1.55, i / (n - 1))
            extra = 0.008 * math.sin(i * 2.4)
            sway = 0.05 * math.sin(i * 1.3)
            pts = [lock(a + sway * t, t, 0.003 + 0.002 * (i % 2), extra) for t in (0, 0.25, 0.5, 0.75, 1)]
            out = V(math.sin(a), -math.cos(a), 0)
            b.tube(f"Lock{i}", pts, lambda t: (lerp(0.013, 0.004, t ** 2.5), lerp(0.008, 0.003, t ** 2)), pal.hair, n=8, m=14, up=out)
        return
    if L.hair == "updo":
        for s in (-1, 1):
            b.tube(f"SideRoll{s}", [(s * 0.07, -0.03, 0.03), (s * 0.086, 0.01, 0.025), (s * 0.08, 0.055, 0.015), (s * 0.04, 0.09, 0.0)],
                   lambda t: 0.004 + 0.012 * math.sin(math.pi * t) ** 0.5, pal.hair, n=14, m=20, up=(0, 0, 1))
            for k in range(5):
                t = k / 4
                b.ellipsoid(f"Puff{s}{k}", (s * lerp(0.084, 0.07, t), lerp(0.0, 0.05, t), lerp(0.012, -0.06, t)), (0.018, 0.03, 0.017), pal.hair, n=16, m=10)
            b.tube(f"Fringe{s}", [(s * 0.01, -0.098, 0.05), (s * 0.045, -0.085, 0.04), (s * 0.072, -0.05, 0.025), (s * 0.082, -0.01, 0.015)],
                   lambda t: lerp(0.006, 0.014, t), pal.hair, n=12, m=16, up=(0, 0, 1))
        b.ellipsoid("Bun", (0, 0.105, -0.01), (0.055, 0.04, 0.05), pal.hair, n=24, m=16)
        b.ellipsoid("HairMass", (0, 0.06, -0.02), (0.075, 0.05, 0.06), pal.hair, n=24, m=16)
        return
    if d >= 2:
        for s in (-1, 1):
            b.tube(f"SideRoll{s}", [(s * 0.074, -0.012, 0.022), (s * 0.084, 0.015, 0.022), (s * 0.078, 0.048, 0.02)],
                   lambda t: 0.003 + 0.009 * math.sin(math.pi * t) ** 0.5, pal.hair, n=14, m=16, up=(0, 0, 1))
        if L.queue:
            b.tube("Queue", [(0, 0.075, -0.05), (0, 0.095, -0.12), (0, 0.11, -0.22), (0, 0.125, -0.33)],
                   lambda t: lerp(0.016, 0.008, t), pal.black, n=12, m=20)
        if d >= 3:
            for s in (-1, 1):
                b.ellipsoid(f"QueueBow{s}", (s * 0.022, 0.108, -0.1), (0.022, 0.008, 0.013), pal.black, rot=Matrix.Rotation(s * 0.3, 3, "Y"))


# ---- Mitre cap -------------------------------------------------------------

CAP_Z = 0.036
CAP_H = 0.27
CAP_W = 0.104  # half arc width of the plate


def plate_halfwidth(v):
    """Ogee outline of the front plate, v in 0..1."""
    return profile([(0, 1.0), (0.18, 0.97), (0.38, 0.84), (0.58, 0.62), (0.76, 0.38), (0.9, 0.17), (1.0, 0.015)], v)[0]


def plate_point(x, h, lift=0.0):
    """Map flat plate coordinates (metres) onto the curved front of the cap."""
    v = h / CAP_H
    R = 0.098
    a = x / R
    y = -0.012 - R * math.cos(a) * lerp(1.0, 0.55, v) + 0.03 * v
    xx = R * math.sin(a) * lerp(1.0, 1.12, v)
    n = V(math.sin(a), -math.cos(a), 0.12).normalized()
    return V(xx, y, CAP_Z + h) + n * lift


def relief_map(n=512):
    """Embossed ornament: border, crown, cartouche with cypher, trophies, grenades."""
    ys, xs = np.mgrid[0:n, 0:n] / (n - 1)
    X = (xs * 2 - 1) * CAP_W
    H = ys * CAP_H
    ax = np.abs(X)
    img = np.zeros((n, n))

    def add(mask, k=1.0):
        np.maximum(img, np.clip(mask, 0, 1) * k, out=img)

    def disc(cx, cy, r, soft=0.002):
        return np.clip((r - np.hypot(ax - cx, H - cy)) / soft, 0, 1)

    def ring(cx, cy, rx, ry, w):
        q = np.hypot((ax - cx) / rx, (H - cy) / ry)
        return np.clip(1 - np.abs(q - 1) * min(rx, ry) / w, 0, 1)

    def bar(x0, y0, x1, y1, w, sym=True):
        P = ax if sym else X
        dx, dy = x1 - x0, y1 - y0
        t = np.clip(((P - x0) * dx + (H - y0) * dy) / (dx * dx + dy * dy), 0, 1)
        return np.clip(1 - (np.hypot(P - x0 - t * dx, H - y0 - t * dy) / w) ** 2, 0, 1)

    hw = np.array([plate_halfwidth(v) for v in ys[:, 0]])[:, None] * CAP_W
    edge = np.minimum(hw - ax, H)
    add(np.clip(1 - np.abs(edge - 0.007) / 0.003, 0, 1))
    add(np.clip(1 - np.abs(edge - 0.014) / 0.0015, 0, 1), 0.7)
    # beading between borders
    add(np.clip(1 - np.abs(edge - 0.0105) / 0.0018, 0, 1) * (np.sin((H + ax) * 900) > 0.3), 0.6)

    # Central cartouche with a domed field.
    cy = 0.125
    q = np.hypot(ax / 0.034, (H - cy) / 0.044)
    add(np.clip(1 - q ** 2, 0, 1) ** 0.5, 0.35)
    add(ring(0, cy, 0.035, 0.045, 0.004))
    ang = np.arctan2((H - cy) / 0.045, X / 0.035)
    add(np.clip(1 - np.abs(q - 1.12 - 0.05 * np.sin(ang * 16)) / 0.05, 0, 1), 0.8)
    # Cypher F L.
    for seg in ((-0.014, 0.105, -0.014, 0.145), (-0.014, 0.145, 0.0, 0.145), (-0.014, 0.127, -0.003, 0.127),
                (0.005, 0.145, 0.005, 0.105), (0.005, 0.105, 0.018, 0.105)):
        add(bar(*seg, 0.0032, sym=False))
    # Crown above.
    add(bar(0, 0.182, 0.02, 0.182, 0.004))
    for k, (tx, ty) in enumerate(((0.0, 0.212), (0.011, 0.206), (0.021, 0.2))):
        add(bar(tx * 0.9, 0.184, tx, ty, 0.003))
        add(disc(tx, ty + 0.003, 0.0035))
    add(ring(0, 0.186, 0.02, 0.02, 0.002) * (H > 0.186), 0.8)
    add(bar(0, 0.222, 0, 0.238, 0.002))
    add(bar(0, 0.232, 0.005, 0.232, 0.002))
    # Trophies: crossed flags and spears fanning from below the cartouche.
    for k in range(5):
        a = math.radians(8 + k * 17)
        L = 0.075 - k * 0.004
        add(bar(0.01, 0.07, 0.01 + L * math.cos(a), 0.07 + L * math.sin(a), 0.0022), 0.8)
        add(disc(0.01 + L * math.cos(a), 0.07 + L * math.sin(a), 0.004), 0.9)
    add(np.clip(1 - np.hypot((ax - 0.058) / 0.014, (H - 0.105) / 0.02), 0, 1) * 2, 0.5)
    # Drum and flaming grenades along the base.
    add(((ax < 0.02) & (H > 0.03) & (H < 0.062)).astype(float), 0.5)
    add(bar(0, 0.03, 0.021, 0.03, 0.003))
    add(bar(0, 0.062, 0.021, 0.062, 0.003))
    for k in range(3):
        add(bar(k * 0.007, 0.032, k * 0.007 + 0.006, 0.06, 0.0015))
    for cx, r in ((0.045, 0.011), (0.074, 0.009)):
        g = np.clip(1 - (np.hypot(ax - cx, H - 0.036) / r) ** 2, 0, 1)
        add(g ** 0.5)
        for f in (-1, 0, 1):
            add(bar(cx + f * 0.002, 0.036 + r, cx + f * 0.007, 0.036 + r + 0.014 - abs(f) * 0.004, 0.0025), 0.9)
    # Laurel sprays beside the cartouche.
    for k in range(7):
        a = math.radians(-60 + k * 20)
        px, py = 0.047 * math.cos(a), cy + 0.056 * math.sin(a)
        add(bar(px, py, px + 0.006, py + 0.01, 0.003), 0.75)

    # Soften.
    for _ in range(2):
        img = (img + np.roll(img, 1, 0) + np.roll(img, -1, 0) + np.roll(img, 1, 1) + np.roll(img, -1, 1)) / 5
    return img


def _sample(img, x, h):
    n = img.shape[0]
    i = min(n - 1, max(0, int((x / CAP_W * 0.5 + 0.5) * (n - 1))))
    j = min(n - 1, max(0, int(h / CAP_H * (n - 1))))
    return float(img[j, i])


def _plate_material(pal, img):
    import bpy

    mat = bpy.data.materials.new("Brass_Plate")
    if mat.node_tree is None:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image_from_array("MitreRelief", img)
    tex.extension = "EXTEND"
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.05
    ramp.color_ramp.elements[0].color = (*srgb("#6e4c1a"), 1)
    ramp.color_ramp.elements[1].position = 0.6
    ramp.color_ramp.elements[1].color = (*srgb("#e2b04e"), 1)
    nt.links.new(tex.outputs["Color"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.3
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.8
    bump.inputs["Distance"].default_value = 0.002
    nt.links.new(tex.outputs["Color"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def bag_point(a, v, lift=0.0):
    """Cloth bag behind the plate. a = 0 front, pi back."""
    top = plate_point(0, CAP_H * 0.97)
    rx = lerp(0.084, 0.006, v ** 1.5)
    front = lerp(-0.104, top.y + 0.004, v)
    back = lerp(0.108, top.y + 0.012, v ** 1.25)
    cy, ry = (front + back) / 2, (back - front) / 2
    x, y = rx * math.sin(a), cy - ry * math.cos(a)
    n = V(math.sin(a), -math.cos(a), 0.3).normalized()
    return V(x, y, lerp(CAP_Z, top.z, v)) + n * lift


def build_mitre(b, pal):
    d = b.detail
    b.grid("MitreBag", lambda u, v: bag_point(u * TAU, v), b.res(64), b.res(32), pal.blue, closed=True, cap1=True, solid=0.003)
    # Red crown band piped white.
    b.grid("MitreBand", lambda u, v: bag_point(u * TAU, lerp(0.0, 0.2, v), 0.004), b.res(64), 6, pal.red, closed=True, solid=0.004)

    img = relief_map() if d >= 3 else None
    nu, nv = (180, 240) if d >= 3 else (b.res(40), b.res(40))

    def coords(u, v):
        return (u * 2 - 1) * plate_halfwidth(v) * CAP_W, v * CAP_H

    def plate(u, v):
        x, h = coords(u, v)
        lift = 0.006 + (0.0025 * _sample(img, x, h) if img is not None else 0.0)
        return plate_point(x, h, lift)

    mat = _plate_material(pal, img) if img is not None else pal.brass
    obj = b.grid("MitrePlate", plate, nu, nv, mat, solid=0.003)
    if img is not None:
        uv = obj.data.uv_layers.new(name="UVMap")
        data = []
        for loop in obj.data.loops:
            j, i = divmod(loop.vertex_index, nu + 1)
            x, h = coords(i / nu, j / nv)
            data.extend((x / CAP_W * 0.5 + 0.5, h / CAP_H))
        uv.data.foreach_set("uv", data)

    top = plate_point(0, CAP_H)
    b.ellipsoid("Pompom", top + V(0, 0.004, 0.014), (0.021, 0.021, 0.019), pal.white, n=32, m=20,
                deform=(lambda q: 1 + 0.06 * math.sin(q.x * 40) * math.sin(q.y * 37 + q.z * 31)) if d >= 3 else None)

    if d >= 2:
        for v in (0.015, 0.19):
            b.grid(f"MitrePiping{v}", lambda u, w, v=v: bag_point(u * TAU, v + (w - 0.5) * 0.025, 0.006), 64, 1, pal.white, closed=True)
        for a in (2.1, math.pi, TAU - 2.1):
            b.tube(f"MitreCord{a:.1f}", [bag_point(a, lerp(0.2, 0.98, i / 8), 0.003) for i in range(9)], 0.0035, pal.white, n=8, m=20, up=(0, 1, 0))
        outline = [plate_point(-plate_halfwidth(i / 20) * CAP_W, i / 20 * CAP_H, 0.007) for i in range(21)]
        outline += [plate_point(plate_halfwidth(i / 20) * CAP_W, i / 20 * CAP_H, 0.007) for i in range(19, -1, -1)]
        b.tube("MitreRim", outline, 0.0028, pal.brass, n=8, m=80)
        b.tube("MitreRimLow", [plate_point(lerp(-1, 1, i / 12) * CAP_W, 0.002, 0.007) for i in range(13)], 0.0028, pal.brass, n=8, m=24, up=(0, 0, 1))
    if d == 2:
        b.ellipsoid("MitreBoss", plate_point(0, 0.125, 0.008), (0.03, 0.04, 0.006), pal.brass_dark, rot=facing((0, -1, 0.12)))
    if d >= 3:
        for a in (1.75, 2.6, TAU - 2.6, TAU - 1.75):
            c = bag_point(a, 0.09, 0.006)
            n = V(math.sin(a), -math.cos(a), 0)
            b.ellipsoid(f"BandGrenade{a:.1f}", c, (0.009, 0.009, 0.004), pal.brass, rot=facing(n))
            side = V(math.cos(a), math.sin(a), 0)
            for f in (-1.5, -0.5, 0.5, 1.5):
                b.tube(f"BandFlame{a:.1f}{f}", [c + V(0, 0, 0.006), c + V(0, 0, 0.02) + side * f * 0.004], lambda t: lerp(0.0025, 0.0005, t), pal.brass, n=6, m=3, up=n)
