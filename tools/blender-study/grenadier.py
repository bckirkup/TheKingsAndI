"""Bishop study: a private of the Hesse-Kassel Grenadier-Regiment Rall, 1776.

Units are metres. The figure faces -Y, so his right hand is on -X.
Detail 1: proportions and silhouette.
Detail 2: uniform construction, equipment, simple face.
Detail 3: sculpted face, lace, buttons, embossed mitre plate, cloth folds, textured materials.
"""

from __future__ import annotations

import math
from dataclasses import replace

from mathutils import Euler, Matrix, Quaternion

from head import build_head
from meshkit import TAU, V, facing, frame, gauss, lerp, profile, smooth, spline
from moods import MOODS

# z, half-width, front, back
TORSO = [
    (0.84, 0.150, 0.085, 0.100),
    (0.92, 0.172, 0.105, 0.125),
    (1.02, 0.165, 0.112, 0.112),
    (1.12, 0.152, 0.112, 0.100),
    (1.24, 0.165, 0.128, 0.108),
    (1.34, 0.180, 0.138, 0.118),
    (1.40, 0.188, 0.130, 0.118),
    (1.435, 0.190, 0.118, 0.112),
    (1.458, 0.184, 0.104, 0.104),
    (1.474, 0.166, 0.092, 0.096),
    (1.490, 0.136, 0.080, 0.088),
    (1.506, 0.104, 0.070, 0.080),
    (1.524, 0.080, 0.062, 0.075),
    (1.55, 0.064, 0.054, 0.07),
]


def torso(a, z, off=0.0):
    """a = 0 front centre, +pi/2 is his left side (+X)."""
    w, f, bk = profile(TORSO, z)
    s, c = math.sin(a), math.cos(a)
    depth = f if c > 0 else bk
    x = (w + off) * math.copysign(abs(s) ** 0.9, s)
    y = -(depth + off) * math.copysign(abs(c) ** 0.9, c)
    return V(x, y, z)


def torso_n(a, z):
    p = torso(a, z)
    du = torso(a + 0.01, z) - p
    dv = torso(a, z + 0.01) - p
    return du.cross(dv).normalized()


def coat_open(z):
    """Half-angle of the coat's front opening."""
    return profile([(0.56, 1.05), (0.75, 0.92), (0.95, 0.62), (1.12, 0.30), (1.30, 0.20), (1.44, 0.26), (1.53, 0.55)], z)[0]


def coat(a, z, off=0.0, folds=True):
    base = 0.016
    if z >= 1.05:
        if folds:
            off += 0.0025 * math.sin(z * 70 + a * 5) * gauss(z, 1.15, 0.08)
        return torso(a, z, base + off)
    t = (1.05 - z) / 0.49
    s, c = math.sin(a), math.cos(a)
    flare = 0.075 * t ** 1.1
    if folds:
        flare += 0.014 * t * math.sin(a * 9 + 0.6 + t) + 0.007 * t * math.sin(a * 19 + 2)
    hip = 0.012 * gauss(z, 0.93, 0.08)
    w = 0.163 + base + off + flare * 0.75 + hip
    depth = (0.112 if c > 0 else 0.108) + base + off + hip + flare * (0.55 if c > 0 else 1.2)
    return V(w * math.copysign(abs(s) ** 0.9, s), -depth * math.copysign(abs(c) ** 0.9, c), z)


def coat_n(a, z):
    p = coat(a, z, folds=False)
    return (coat(a + 0.01, z, folds=False) - p).cross(coat(a, z + 0.01, folds=False) - p).normalized()


def _coat_extent(z):
    side, front, back = coat(math.pi / 2, z, folds=False), coat(0, z, folds=False), coat(math.pi, z, folds=False)
    return side.x, -front.y, back.y


def _inside_coat(p):
    w, f, bk = _coat_extent(p.z)
    e = 2 / 0.9
    return (abs(p.x) / w) ** e + (abs(p.y) / (f if p.y < 0 else bk)) ** e < 1


def on_coat(origin, direction, off=0.0):
    """Point and normal where a ray from inside the torso leaves the coat."""
    direction = V(direction).normalized()
    lo, hi = 0.0, 0.6
    for _ in range(22):
        mid = (lo + hi) / 2
        if _inside_coat(origin + direction * mid):
            lo = mid
        else:
            hi = mid
    p = origin + direction * lo
    w, f, bk = _coat_extent(p.z)
    sx = abs(p.x) / w
    cy = abs(p.y) / (f if p.y < 0 else bk)
    a = math.atan2(math.copysign(sx ** (1 / 0.9), p.x), math.copysign(cy ** (1 / 0.9), -p.y))
    n = coat_n(a, min(p.z, 1.535))
    return p + n * off, n


def button(b, pal, name, p, n, r=0.011):
    b.ellipsoid(name, p, (r, r, r * 0.45), pal.brass, rot=facing(n), n=14, m=6)


HIP = V(0, 0, 1.0)


def _about(pivot, R):
    return Matrix.Translation(pivot) @ R.to_4x4() @ Matrix.Translation(-pivot)


def _euler(deg):
    return Euler([math.radians(a) for a in deg], "XYZ").to_matrix()


class Posture:
    """Maps rest-space points to the posed figure."""

    def __init__(self, mood):
        self.mood = mood
        self.drop = Matrix.Translation((0, 0, -mood.crouch))
        self.lean = _about(HIP, _euler(mood.lean))
        self.full = self.drop @ self.lean

    def warp(self, obj, rigid=False):
        if rigid:
            obj.data.transform(self.full)
            return
        q = self.lean.to_quaternion()
        for v in obj.data.vertices:
            # Blend the lean in across the hips so the coat stays over the legs.
            k = smooth(0.80, 1.12, v.co.z)
            R = Quaternion().slerp(q, k)
            v.co = self.drop @ (HIP + R @ (v.co - HIP))
        obj.data.update()


def build_grenadier(b, pal, mood_name="idle", look=None):
    d = b.detail
    # Copy so the pack Mood hook can overlay clips. A bare MOODS lookup
    # reuses the singleton and never runs Mood.__init__.
    mood = replace(MOODS[mood_name]) if isinstance(mood_name, str) else mood_name
    pose = Posture(mood)
    b.group("Base")
    _base(b, pal)
    b.group("Legs")
    _legs(b, pal, mood)
    start = len(b.objects)
    b.group("Body")
    _body(b, pal)
    if d >= 2:
        b.group("Equipment")
        _equipment(b, pal)
    for obj in b.objects[start:]:
        pose.warp(obj)
    start = len(b.objects)
    b.group("Arms")
    _arms(b, pal, mood)
    for obj in b.objects[start:]:
        pose.warp(obj, rigid=True)
    start = len(b.objects)
    b.group("Musket")
    _musket(b, pal, mood)
    for obj in b.objects[start:]:
        if mood.carried:
            pose.warp(obj, rigid=True)
        else:
            # Keep the butt planted and the grip in the hand.
            g = V(mood.grip)
            obj.data.transform(_swing(g, pose.full @ g))
    b.group("Head")
    b.root = b.empty("HeadPivot", (0, 0, 0), scale=1.06)
    neck = V(0, 0.01, 1.58)
    b.root.matrix_world = pose.full @ _about(neck, _euler(mood.head)) @ Matrix.Translation((0, 0, 1.705)) @ Matrix.Scale(1.06, 4)
    if look is None:
        build_head(b, pal, mood.face, mood.cap_tilt)
    else:
        build_head(b, pal, mood.face, mood.cap_tilt, look)
    b.root = None


def _swing(g, target):
    """Rotate a grounded musket about its butt so the grip follows the hand."""
    butt = V(g.x, g.y, 0)
    return _about(butt, (g - butt).rotation_difference(target - butt).to_matrix())


def _base(b, pal):
    keys = [(-0.16, 0.40), (-0.15, 0.43), (-0.11, 0.43), (-0.09, 0.40), (-0.05, 0.385), (-0.03, 0.40), (-0.005, 0.395), (0.0, 0.38)]

    def fn(u, v):
        z = lerp(-0.16, 0.0, v)
        r = profile(keys, z)[0]
        return V(r * math.cos(u * TAU), r * math.sin(u * TAU), z)

    b.grid("Plinth", fn, 96, 48, pal.base, closed=True, cap0=True, cap1=True)
    if b.detail >= 2:
        b.grid("PlinthRing", lambda u, v: V(0.433 * math.cos(u * TAU), 0.433 * math.sin(u * TAU), lerp(-0.138, -0.122, v)), 96, 1, pal.brass, closed=True)


LEG = [  # t from hip to ankle: (half width, half depth)
    (0.0, 0.094, 0.100), (0.2, 0.086, 0.092), (0.40, 0.062, 0.066), (0.50, 0.054, 0.058),
    (0.56, 0.050, 0.054), (0.67, 0.060, 0.066), (0.80, 0.043, 0.048), (0.93, 0.033, 0.040), (1.0, 0.037, 0.046),
]


def _legs(b, pal, mood):
    d = b.detail
    half, right_y, left_y = mood.stance
    c = mood.crouch
    for s, fy in ((-1, right_y), (1, left_y)):
        hip = V(s * 0.092, 0.01, 0.98 - c)
        knee = V(s * lerp(0.092, half, 0.6), fy * 0.6 - 0.01 - 1.6 * c, 0.53 - 0.4 * c)
        calf = V(s * lerp(0.092, half, 0.8), fy * 0.8 + 0.012 - 1.0 * c, 0.38 - 0.2 * c)
        ankle = V(s * half, fy + 0.01, 0.08)
        path = spline([hip, knee, calf, ankle], 61)

        def seg(t0, t1):
            return path[int(t0 * 60): int(t1 * 60) + 1]

        def rad(t0, t1, extra=0.0):
            def r(t):
                w, dp = profile(LEG, lerp(t0, t1, t))
                return (w + extra, dp + extra)
            return r

        crease = (lambda a, t: 1 + 0.03 * math.sin(t * 38 + 2 * math.sin(a)) * smooth(0.3, 0.9, t)) if d >= 3 else None
        b.tube(f"Breeches{s}", seg(0, 0.56), rad(0, 0.56), pal.straw, n=b.res(32), m=b.res(40), shape=crease)
        wrinkle = (lambda a, t: 1 + 0.035 * math.sin(t * 60 + a * 2) * smooth(0.75, 1, t) + 0.02 * math.sin(t * 50) * gauss(t, 0.12, 0.06)) if d >= 3 else None
        b.tube(f"Gaiter{s}", seg(0.45, 1.0), rad(0.45, 1.0, 0.005), pal.gaiter, n=b.res(32), m=b.res(40), shape=wrinkle)
        if d >= 2:
            b.tube(f"Garter{s}", seg(0.55, 0.585), rad(0.55, 0.585, 0.009), pal.black, n=32, m=2)
        if d >= 3:
            for i in range(16):
                t = lerp(0.48, 0.98, i / 15)
                p = path[round(t * 60)]
                w, _ = profile(LEG, t)
                button(b, pal, f"GaiterBtn{s}_{i}", p + V(s * (w + 0.006), 0, 0), (s, 0, 0), 0.0055)
            p = path[34]
            b.box(f"GarterBuckle{s}", p + V(s * 0.066, -0.01, 0), (0.006, 0.03, 0.035), pal.brass, 0.002)
        _shoe(b, pal, s, ankle)


def _shoe(b, pal, s, ankle):
    R = Matrix.Rotation(s * 0.22, 3, "Z")
    o = V(ankle.x, ankle.y, 0)
    keys = [(0.0, 0.02, 0.05), (0.08, 0.036, 0.085), (0.3, 0.042, 0.10), (0.55, 0.05, 0.07), (0.8, 0.05, 0.05), (0.95, 0.036, 0.04), (1.0, 0.015, 0.03)]

    def fn(u, v):
        w, h = profile(keys, v)
        a = u * TAU
        y = lerp(0.075, -0.2, v)
        z = max(0.004, h / 2 + (h / 2) * math.sin(a) * 1.15)
        return o + R @ V(w * math.cos(a), y, z)

    b.grid(f"Shoe{s}", fn, 24, 24, pal.black, closed=True, cap0=True, cap1=True, flip=True)
    if b.detail >= 2:
        b.box(f"Heel{s}", o + R @ V(0, 0.04, 0.015), (0.06, 0.06, 0.03), pal.black, 0.006, R)


def _body(b, pal):
    d = b.detail
    folds = d >= 3
    # Seat of the breeches and the waistcoat.
    b.ellipsoid("Seat", (0, 0.01, 0.93), (0.17, 0.112, 0.12), pal.straw, n=40, m=20)

    def vest(u, v):
        a = u * TAU
        front = max(0.0, math.cos(a))
        hem = 0.93 - 0.07 * front ** 3 + 0.05 * gauss(math.sin(a), 0, 0.12) * front
        z = lerp(hem, 1.54, v)
        off = 0.006 + 0.02 * smooth(1.02, 0.9, z) * front
        return torso(a, z, off)

    b.grid("Waistcoat", vest, b.res(64), b.res(40), pal.straw, closed=True, solid=0.005)

    def shell(u, v):
        # Spend extra rows on the nearly flat top of the shoulders.
        z = lerp(0.57, 1.42, v / 0.75) if v < 0.75 else lerp(1.42, 1.525, (v - 0.75) / 0.25)
        o = coat_open(z)
        a = lerp(o, TAU - o, u)
        # Skirts rise slightly toward the front.
        lift = 0.05 * (1 - (z - 0.57) / 0.955) ** 4 * max(0, math.cos(a))
        p = coat(a, z, folds=folds)
        return p + V(0, 0, lift)

    b.grid("Coat", shell, b.res(140), b.res(70), pal.blue, solid=0.008)

    # Turnbacks: red lining folded back along the skirt edges.
    for s in (-1, 1):
        def turn(u, v, s=s):
            z = lerp(0.60, 1.06, v)
            width = lerp(0.62, 0.03, v ** 0.7)
            a = coat_open(z) + u * width
            aa = a if s > 0 else TAU - a
            lift = 0.05 * max(0, 1 - (z - 0.57) / 0.955) ** 4 * max(0, math.cos(aa))
            return coat(aa, z, 0.006, folds) + V(0, 0, lift)
        b.grid(f"Turnback{s}", turn, 16, 30, pal.red, solid=0.004, flip=s < 0)

    # Collar and neck stock.
    def neck(a, z, r):
        return V(r * math.sin(a), 0.012 - (r + 0.003) * math.cos(a), z)

    def collar(u, v):
        a = lerp(0.5, TAU - 0.5, u)
        low = torso(a, 1.522, 0.014)
        high = neck(a, 1.565 - 0.012 * max(0, math.cos(a)), 0.072)
        return low.lerp(high, v)

    b.grid("Collar", collar, 48, 6, pal.red, solid=0.006)
    b.grid("Stock", lambda u, v: neck(u * TAU, lerp(1.52, 1.585, v), 0.064), 40, 4, pal.stock, closed=True, solid=0.004)

    if d < 2:
        return
    for s in (-1, 1):
        # Eight buttons a side in four pairs, with white lace loops.
        for k in range(8):
            z = 1.43 - (k // 2) * 0.088 - (k % 2) * 0.034
            a = s * (coat_open(z) + 0.2)
            p, n = coat(a, z, 0.004, False), coat_n(a, z)
            button(b, pal, f"CoatBtn{s}_{k}", p + n * 0.003, n)
            if d >= 3:
                b.grid(f"Lace{s}_{k}", lambda u, v, a=a, z=z, s=s: coat(a + s * lerp(-0.1, 0.42, u), z + (v - 0.5) * 0.018, 0.003, False), 8, 1, pal.white, solid=0.002, flip=s < 0)
        # Shoulder strap, lying along the top of the shoulder and over the belt.
        def strap(u, v, s=s):
            # Measured across the belt so the strap spans it and lands on the coat at both ends.
            across = lerp(BELT_HALF + 0.018, -BELT_HALF - 0.020, v)
            o = BELT_C + BELT_N * across + V(0, 0.005 + (u - 0.5) * 0.036, 0)
            ray = BELT_U.copy()
            over = 0.011 * smooth(BELT_HALF + 0.013, BELT_HALF + 0.001, abs(across))
            if s < 0:
                o.x, ray.x, over = -o.x, -ray.x, 0.0
            return on_coat(o, ray, 0.004 + over)[0]
        b.grid(f"ShoulderStrap{s}", strap, 4, 32, pal.red, solid=0.004, flip=s < 0)
    if d >= 3:
        for k in range(11):
            z = 1.47 - k * 0.045
            button(b, pal, f"VestBtn{k}", torso(0.03, z, 0.008), torso_n(0.03, z), 0.007)
        b.grid("VestSeam", lambda u, v: torso(lerp(-0.012, 0.012, u), lerp(0.93, 1.5, v), 0.0075), 1, 20, pal.sling)
        for s in (-1, 1):
            button(b, pal, f"BackBtn{s}", coat(math.pi + s * 0.45, 1.1, 0.004), coat_n(math.pi + s * 0.45, 1.1))
            b.grid(f"Pocket{s}", lambda u, v, s=s: coat(s * lerp(1.55, 2.2, u), lerp(0.93 - 0.02 * math.sin(u * 9.4), 1.0, v), 0.008, False), 12, 3, pal.blue, solid=0.004, flip=s < 0)
            for k in range(2):
                a = s * (1.72 + 0.3 * k)
                button(b, pal, f"PocketBtn{s}{k}", coat(a, 0.91, 0.01, False), coat_n(a, 0.91), 0.009)


def musket_frame(mood):
    """Maps musket-local coordinates (butt at origin, barrel along +Z) to rest space."""
    axis = V(mood.barrel).normalized()
    R = V(0, 0, 1).rotation_difference(axis).to_matrix().to_4x4() @ Matrix.Rotation(math.radians(mood.roll), 4, "Z")
    return Matrix.Translation(V(mood.grip)) @ R @ Matrix.Translation((0, 0, -mood.grip_at))


def _arms(b, pal, mood):
    d = b.detail
    for s, arm in ((-1, mood.right), (1, mood.left)):
        # The sleeve grows out of the armhole, below and outside the belt's path.
        elbow, wrist = V(arm.elbow), V(arm.wrist)
        root = V(s * 0.14, 0.008, 1.392)
        joint = V(s * 0.218, 0.008, 1.412)
        down = (elbow - joint).normalized()
        joint.z += 0.012 * smooth(-0.6, 0.2, down.z)
        down = (elbow - joint).normalized()
        path = spline([root, joint, joint + down * 0.11, elbow, elbow.lerp(wrist, 0.5), wrist], 41)
        keys = [(0, 0.05), (0.1, 0.058), (0.2, 0.059), (0.35, 0.055), (0.55, 0.05), (0.75, 0.048), (1, 0.042)]
        fold = (lambda a, t: 1 + 0.05 * math.sin(t * 45 + 1.5 * math.sin(a)) * gauss(t, 0.58, 0.14)) if d >= 3 else None
        b.tube(f"Sleeve{s}", path[:34], lambda t: profile(keys, t * 0.82)[0], pal.blue, n=b.res(28), m=b.res(40), shape=fold)
        b.tube(f"Cuff{s}", path[30:], lambda t: lerp(0.054, 0.056, t), pal.red, n=b.res(28), m=10)
        dirv = (path[-1] - path[-4]).normalized()
        if d >= 3:
            out = V(s, -0.5, 0.1)
            out = (out - dirv * out.dot(dirv)).normalized()
            for k in range(2):
                button(b, pal, f"CuffBtn{s}{k}", path[24 + 4 * k] + out * 0.05, out, 0.009)
        if arm.hand == "grip":
            at, axis = arm.hold or (mood.grip, mood.barrel)
            _grip(b, pal, s, wrist, V(at), V(axis).normalized(), 0.026 if arm.hold else 0.034)
        else:
            _hand(b, pal, s, wrist, dirv, arm)


def _grip(b, pal, s, wrist, grip, axis, r=0.034):
    """A fist closed around the musket."""
    back = wrist - grip
    back = (back - axis * back.dot(axis)).normalized()
    side = axis.cross(back) * s  # thumb side of the grip
    palm = grip + back * (r - 0.012) - side * (r - 0.004)
    b.tube(f"Wrist{s}", [wrist - (palm - wrist).normalized() * 0.03, wrist, palm], lambda t: (0.03, 0.026), pal.skin_plain, n=16, m=6)
    b.ellipsoid(f"Palm{s}", palm, (0.035, 0.02, 0.045), pal.skin_plain, rot=frame(back, axis))
    if b.detail < 2:
        b.ellipsoid(f"Fist{s}", grip, (0.042, 0.042, 0.045), pal.skin_plain, rot=frame(back, axis))
        return

    def around(a, h, r=r):
        return grip + (back * math.cos(a) + side * math.sin(a)) * r + axis * h

    for k in range(4):
        h = 0.03 - k * 0.021
        pts = [around(a, h) for a in (-1.1, -1.9, -2.7, -3.5, -4.2 + 0.15 * k)]
        b.tube(f"Finger{s}_{k}", pts, lambda t: lerp(0.0105, 0.0085, t), pal.skin_plain, n=10, m=16, up=axis)
    b.tube(f"Thumb{s}", [around(-0.5, 0.03), around(0.5, 0.045, r + 0.002), around(1.4, 0.04)], lambda t: lerp(0.013, 0.009, t), pal.skin_plain, n=10, m=10, up=axis)


def _hand(b, pal, s, wrist, dirv, arm):
    fwd = dirv
    n = V(arm.palm)
    n = (n - fwd * n.dot(fwd)).normalized()  # out of the palm
    across = n.cross(fwd) * s  # toward the thumb
    fist = arm.hand == "fist"
    curl = 1.0 if fist else arm.curl

    k_s = arm.scale

    def P(x, y, z):
        return wrist + (across * x + n * y + fwd * z) * k_s

    R = frame(across, fwd)
    b.ellipsoid(f"Palm{s}", P(0, 0, 0.045), (0.043 * k_s, (0.024 if fist else 0.019) * k_s, 0.055 * k_s), pal.skin_plain, rot=R)
    if fist and b.detail >= 2:
        b.ellipsoid(f"Knuckles{s}", P(0, 0.016, 0.085), (0.043 * k_s, 0.03 * k_s, 0.03 * k_s), pal.skin_plain, rot=R)
    if b.detail < 2:
        b.ellipsoid(f"Hand{s}", P(0, 0.01 * curl, 0.10 - 0.03 * curl), (0.04, 0.02 + 0.01 * curl, 0.045 - 0.015 * curl), pal.skin_plain, rot=R)
        return
    for k, L in enumerate((0.075, 0.082, 0.077, 0.062)):
        x = 0.03 - k * 0.02
        fan = (1.5 - k) * 0.012 * arm.spread
        pts, y, z, ang = [P(x, 0, 0.075)], 0.0, 0.085, 0.0
        pts.append(P(x, y, z))
        for j, seg in enumerate((0.45, 0.3, 0.25)):
            ang += curl * (1.5, 1.6, 1.0)[j]
            y += math.sin(ang) * L * seg
            z += math.cos(ang) * L * seg
            pts.append(P(x + fan * (j + 1) / 2, y, z))
        b.tube(f"Finger{s}_{k}", pts, lambda t: lerp(0.0112, 0.0085, t) * k_s, pal.skin_plain, n=10, m=14, up=across)
    if fist:
        thumb = [P(0.03, 0.005, 0.03), P(0.05, 0.03, 0.065), P(0.02, 0.05, 0.09)]
    else:
        thumb = [P(0.03, 0, 0.03), P(0.058 + 0.01 * arm.spread, 0.012, 0.065), P(0.06 + 0.025 * arm.spread, 0.025 - 0.015 * arm.spread, 0.10)]
    b.tube(f"Thumb{s}", thumb, lambda t: lerp(0.014, 0.0095, t) * k_s, pal.skin_plain, n=10, m=10, up=n)


# The cross belt lies in a tilted plane from the right hip to the left shoulder,
# crossing the shoulder between the collar and the sleeve seam.
BELT_HALF = 0.032
BELT_C = V(-0.02, 0.0, 1.27)
BELT_U = V(0.31, 0.0, 0.46).normalized()
BELT_N = V(0, 1, 0).cross(BELT_U).normalized()


def belt_point(t, across=0.0, off=0.010):
    """t = 0 on the shoulder, 0.25 at the chest, 0.5 at the hip."""
    a = t * TAU
    ray = BELT_U * math.cos(a) + V(0, -1, 0) * math.sin(a)
    return on_coat(BELT_C + BELT_N * across, ray, off)


def _equipment(b, pal):
    d = b.detail
    # Cartridge-box belt over the left shoulder to the right hip.
    rows = [[belt_point(i / 128, lerp(-BELT_HALF, BELT_HALF, k / 4))[0] for k in range(5)] for i in range(128)]
    b.grid("CrossBelt", lambda u, v: rows[round(v * 128) % 128][round(u * 4)], 4, 128, pal.belt, solid=0.005, flip=True)
    # Waist belt, under the coat fronts and over the waistcoat.
    b.grid("WaistBelt", lambda u, v: torso(u * TAU, lerp(1.075, 1.125, v), 0.012), 64, 2, pal.belt, closed=True, solid=0.004)
    b.box("WaistBuckle", torso(0, 1.10, 0.016), (0.06, 0.008, 0.058), pal.brass, 0.003)

    # Cartridge box on the right rear hip.
    a = -2.2
    n = coat_n(a, 0.98)
    n.z = 0
    n.normalize()
    R = frame(n.cross(V(0, 0, 1)), (0, 0, 1))  # local +Y points outward
    c = coat(a, 0.98, 0.06, False)
    b.box("CartridgeBox", c, (0.24, 0.08, 0.15), pal.black, 0.012, R)
    b.box("CartridgeFlap", c + n * 0.042 + V(0, 0, 0.005), (0.245, 0.012, 0.15), pal.black, 0.005, R)
    b.ellipsoid("CartridgeBadge", c + n * 0.05, (0.045, 0.04, 0.006), pal.brass, rot=facing(n))
    if d >= 3:
        side = R @ V(1, 0, 0)
        for i in (-1, 1):
            for j in (-1, 1):
                b.ellipsoid(f"BoxGrenade{i}{j}", c + n * 0.05 + side * i * 0.095 + V(0, 0, j * 0.05), (0.012, 0.012, 0.005), pal.brass, rot=facing(n))
        # Match case on the cross belt.
        p, _ = belt_point(0.17, 0.0, 0.024)
        axis = (belt_point(0.16)[0] - belt_point(0.18)[0]).normalized()
        b.tube("MatchCase", [p - axis * 0.06, p + axis * 0.06], 0.014, pal.brass, n=16, m=4)

    # Hanger (short sword) at the left hip.
    top = V(0.225, -0.10, 1.05)
    axis = V(0.12, 0.55, -0.83).normalized()
    b.tube("Scabbard", [top, top + axis * 0.3, top + axis * 0.62], lambda t: (lerp(0.022, 0.012, t), 0.011), pal.black, n=12, m=10, up=(1, 0, 0))
    b.tube("Chape", [top + axis * 0.54, top + axis * 0.63], lambda t: (lerp(0.015, 0.006, t), 0.012), pal.brass, n=12, m=4, up=(1, 0, 0))
    b.tube("Locket", [top, top + axis * 0.05], (0.024, 0.013), pal.brass, n=12, m=2, up=(1, 0, 0))
    b.tube("Hilt", [top, top - axis * 0.11], 0.014, pal.brass, n=12, m=4)
    b.ellipsoid("Pommel", top - axis * 0.12, 0.02, pal.brass)
    fwd = V(0, -0.83, -0.55).normalized()
    b.tube("KnuckleBow", [top - axis * 0.11, top - axis * 0.07 + fwd * 0.05, top - axis * 0.01 + fwd * 0.045, top + fwd * 0.01 - axis * 0.0, top - fwd * 0.04], 0.005, pal.brass, n=8, m=20, up=(1, 0, 0))
    b.tube("Frog", [torso(1.0, 1.09, 0.014), top + V(-0.01, 0.0, 0.0) + axis * 0.06], (0.025, 0.006), pal.belt, n=8, m=4, up=(1, 0, 0))
    if d >= 3:
        k = top - axis * 0.06 + fwd * 0.05
        b.tube("SwordKnot", [k, k + V(0.01, -0.01, -0.08)], 0.006, pal.white, n=8, m=4)
        b.tube("SwordTassel", [k + V(0.01, -0.01, -0.07), k + V(0.012, -0.012, -0.12)], lambda t: lerp(0.01, 0.018, t), pal.white, n=12, m=4)


def _musket(b, pal, mood):
    d = b.detail
    # Local: z up the barrel, -y is the barrel side, +y the underside (ramrod).
    M = musket_frame(mood)
    R = M.to_3x3()

    def P(x, y, z):
        return M @ V(x, y, z)
    # z, centre y, half depth, half width
    keys = [(0.0, 0.07, 0.062, 0.022), (0.05, 0.066, 0.062, 0.023), (0.22, 0.04, 0.045, 0.022), (0.30, 0.022, 0.024, 0.019),
            (0.36, 0.012, 0.03, 0.022), (0.50, 0.008, 0.028, 0.022), (0.70, 0.006, 0.022, 0.02), (1.40, 0.004, 0.017, 0.017)]

    def stock(u, v):
        z = lerp(0.0, 1.40, v)
        cy, hd, hw = profile(keys, z)
        a = u * TAU
        return P(hw * math.cos(a), cy + hd * math.sin(a), z)

    b.grid("MusketStock", stock, 20, 80, pal.wood, closed=True, cap0=True, cap1=True)
    b.tube("Barrel", [P(0, -0.016, 0.36), P(0, -0.014, 1.50)], lambda t: lerp(0.015, 0.011, t), pal.steel, n=16, m=8)
    if d < 2:
        return
    b.tube("Ramrod", [P(0, 0.03, 0.7), P(0, 0.022, 1.48)], 0.0045, pal.steel, n=8, m=4)
    for z in (0.75, 1.0, 1.25):
        b.tube(f"Pipe{z}", [P(0, 0.028, z), P(0, 0.027, z + 0.04)], 0.007, pal.brass, n=10, m=2)
    b.tube("NoseCap", [P(0, 0.004, 1.38), P(0, 0.004, 1.41)], (0.019, 0.02), pal.brass, n=16, m=2, up=R @ V(0, 1, 0))
    b.box("ButtPlate", P(0, 0.07, 0.004), (0.046, 0.126, 0.01), pal.brass, 0.003, R)
    b.box("Lock", P(0.022, 0.004, 0.42), (0.006, 0.03, 0.14), pal.iron, 0.003, R)
    b.tube("Cock", [P(0.028, 0.01, 0.38), P(0.03, -0.02, 0.37), P(0.03, -0.04, 0.40)], 0.007, pal.iron, n=8, m=8, up=R @ V(1, 0, 0))
    b.tube("TriggerGuard", [P(0, 0.04, 0.30), P(0, 0.075, 0.36), P(0, 0.07, 0.42), P(0, 0.035, 0.46)], 0.005, pal.brass, n=8, m=16, up=R @ V(1, 0, 0))
    # Socket bayonet.
    b.tube("BayonetSocket", [P(0, -0.014, 1.43), P(0, -0.014, 1.51)], 0.0145, pal.steel, n=16, m=2)
    b.tube("BayonetNeck", [P(0, -0.02, 1.50), P(0, -0.045, 1.52), P(0, -0.05, 1.55)], 0.006, pal.steel, n=8, m=8, up=R @ V(1, 0, 0))
    b.tube("BayonetBlade", [P(0, -0.05, 1.54), P(0, -0.05, 1.96)], lambda t: lerp(0.012, 0.001, t), pal.steel, n=3, m=6)
    if d >= 3:
        pts = [P(0, 0.07, 0.22), P(0, 0.11, 0.5), P(0, 0.09, 0.85), P(0, 0.03, 1.18)]
        path = spline(pts, 30)
        w = R @ V(0.016, 0, 0)
        b.ribbon("Sling", [(p - w, p + w) for p in path], pal.sling, solid=0.004, across=1)
