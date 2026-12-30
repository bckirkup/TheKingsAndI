"""The Classic Purist set: turned Staunton pieces in boxwood."""

from __future__ import annotations

import math

import bpy
from mathutils import Matrix

import kit
from horse import _fuse
from materials import _set
from meshkit import TAU, V, lerp, profile, smooth
from wardrobe import lathe, turned


def _wood(pal):
    mat, nt, bsdf = pal._new("Boxwood", "#c8a070", 0.4)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1, 1, 0.12)
    mp.inputs["Location"].default_value = (0.7, 0.3, 0)
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "RINGS"
    wave.rings_direction = "Z"
    wave.inputs["Scale"].default_value = 7.0
    wave.inputs["Distortion"].default_value = 9.0
    wave.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], wave.inputs["Vector"])
    nt.links.new(pal._ramp(nt, wave.outputs["Fac"], "#b48a58", "#c9a06c", 0.0, 1.0), bsdf.inputs["Base Color"])
    pal._bump(nt, bsdf, wave.outputs["Fac"], 0.08, 0.002)
    _set(bsdf, "Coat Weight", 0.25)
    _set(bsdf, "Coat Roughness", 0.3)
    return mat


def _foot(b, pal, wood, R, h=0.32):
    """Felt pad and the moulded foot shared by every piece."""
    lathe(b, "Felt", [(0, R * 0.97), (0.03, R * 0.97)], pal.cloth("Baize", "#1e4a2a", "#2a5a34"), m=1)
    k = [(0.03, 0.98), (0.06, 1.0), (0.12, 0.99), (0.17, 0.92), (0.2, 0.86), (0.24, 0.88), (0.28, 0.84), (0.32, 0.74), (0.4, 0.62), (0.5, 0.55)]
    turned(b, "Foot", [(0.03 + (z - 0.03) * h / 0.47 * 1.0, r * R) for z, r in k], wood, n=128, m=80)
    return 0.03 + h


def _stem(b, wood, z0, z1, r0, r1):
    H = z1 - z0
    turned(b, "Stem", [(z0 - 0.04, r0 * 1.05), (z0, r0), (z0 + H * 0.2, lerp(r0, r1, 0.55)), (z0 + H * 0.6, r1 * 1.02), (z1, r1), (z1 + 0.03, r1 * 1.1)], wood, n=128, m=60)


def _collar(b, wood, z, r, neck):
    turned(b, "Collar", [(z - 0.03, neck), (z, r * 0.8), (z + 0.025, r), (z + 0.05, r * 0.97), (z + 0.07, r * 0.7), (z + 0.09, r * 0.62),
                         (z + 0.11, r * 0.75), (z + 0.135, r * 0.72), (z + 0.16, neck)], wood, n=128, m=70)
    return z + 0.15


def _cut(b, obj, c, size, R):
    cutter = b.box("Cutter", c, size, obj.data.materials[0], 0, R)
    b.objects.remove(cutter)
    cutter.hide_render = True
    cutter.hide_viewport = True
    m = obj.modifiers.new("Cut", "BOOLEAN")
    m.operation, m.object, m.solver = "DIFFERENCE", cutter, "EXACT"


def _begin(b, pal):
    b.group("Piece")
    return _wood(pal)


def king(b, pal, mood_name="idle"):
    wood = _begin(b, pal)
    z = _foot(b, pal, wood, 0.42, 0.36)
    _stem(b, wood, z, 1.12, 0.23, 0.12)
    z = _collar(b, wood, 1.12, 0.25, 0.12)
    turned(b, "Crown", [(z, 0.12), (z + 0.1, 0.14), (z + 0.28, 0.21), (z + 0.33, 0.22), (z + 0.36, 0.19), (z + 0.40, 0.12), (z + 0.44, 0.06), (z + 0.46, 0.05)], wood, n=128, m=80)
    c = V(0, 0, z + 0.6)
    R = Matrix.Rotation(math.radians(28), 3, "Z")
    # Cross pattee.
    for i in range(4):
        A = R @ Matrix.Rotation(i * math.pi / 2, 3, "Y")
        L = 0.16 if i == 2 else 0.12

        def arm(u, v, A=A, L=L):
            a = u * TAU
            wd = lerp(0.03, 0.065, v)
            return c + A @ V(wd * math.copysign(abs(math.cos(a)) ** 0.4, math.cos(a)), 0.035 * math.copysign(abs(math.sin(a)) ** 0.4, math.sin(a)), L * v)
        b.grid("CrossArm", arm, 32, 4, wood, closed=True, cap1=True)


def queen(b, pal, mood_name="idle"):
    wood = _begin(b, pal)
    z = _foot(b, pal, wood, 0.40, 0.34)
    _stem(b, wood, z, 1.05, 0.22, 0.11)
    z = _collar(b, wood, 1.05, 0.23, 0.11)
    turned(b, "Coronet", [(z, 0.11), (z + 0.1, 0.13), (z + 0.26, 0.2), (z + 0.31, 0.215), (z + 0.32, 0.19), (z + 0.30, 0.15)], wood, n=160, m=80,
           mod=lambda a, zz: 1 + 0.06 * abs(math.cos(a * 5)) * smooth(z + 0.2, z + 0.31, zz))
    for i in range(10):
        a = i / 10 * TAU
        b.ellipsoid("CoronetBall", (0.225 * math.cos(a), 0.225 * math.sin(a), z + 0.335), 0.03, wood)
    turned(b, "CoronetDome", [(z + 0.28, 0.16), (z + 0.36, 0.12), (z + 0.41, 0.04)], wood)
    b.ellipsoid("Finial", (0, 0, z + 0.46), 0.065, wood, n=40, m=24)


def rook(b, pal, mood_name="idle"):
    wood = _begin(b, pal)
    z = _foot(b, pal, wood, 0.36, 0.26)
    turned(b, "Tower", [(z - 0.04, 0.21), (z + 0.1, 0.19), (0.75, 0.165), (0.82, 0.17), (0.86, 0.21), (0.9, 0.25), (0.95, 0.26), (1.02, 0.26)], wood, n=128, m=80)
    top = lathe(b, "Battlement", [(1.0, 0.26), (1.16, 0.26), (1.16, 0.19), (1.08, 0.19)], wood, n=128, m=2)
    for i in range(3):
        _cut(b, top, (0, 0, 1.16), (0.7, 0.09, 0.14), Matrix.Rotation(i * math.pi / 3 + 0.3, 3, "Z"))
    bev = top.modifiers.new("Bevel", "BEVEL")
    bev.width, bev.segments = 0.006, 2


def bishop(b, pal, mood_name="idle"):
    wood = _begin(b, pal)
    z = _foot(b, pal, wood, 0.36, 0.30)
    _stem(b, wood, z, 0.88, 0.2, 0.1)
    z = _collar(b, wood, 0.88, 0.21, 0.1)
    head = turned(b, "Mitre", [(z - 0.02, 0.09), (z + 0.06, 0.15), (z + 0.16, 0.185), (z + 0.27, 0.16), (z + 0.37, 0.09), (z + 0.43, 0.035)], wood, n=128, m=80)
    R = Matrix.Rotation(math.radians(28), 3, "Z") @ Matrix.Rotation(0.75, 3, "Y")
    _cut(b, head, V(0, 0, z + 0.27) + R @ V(0.12, 0, 0.0), (0.26, 0.6, 0.04), R)
    b.ellipsoid("Finial", (0, 0, z + 0.47), 0.05, wood, n=32, m=20)


def knight(b, pal, mood_name="idle"):
    wood = _begin(b, pal)
    z = _foot(b, pal, wood, 0.36, 0.28)
    turned(b, "Plinth", [(z - 0.04, 0.2), (z + 0.03, 0.24), (z + 0.07, 0.25), (z + 0.1, 0.22)], wood, n=128, m=30)
    start = len(b.objects)
    o = V(0, 0, z + 0.06)
    P = lambda x, y, zz: o + V(x, y, zz)  # noqa: E731
    # Carved horse head facing -Y.
    nk = [(0, 0.17, 0.24), (0.3, 0.15, 0.23), (0.65, 0.12, 0.18), (1, 0.1, 0.13)]
    b.tube("Neck", [P(0, 0.02, 0.0), P(0, 0.06, 0.25), P(0, 0.08, 0.5), P(0, 0.02, 0.72)], lambda t: profile(nk, t), wood, n=32, m=30, up=(0, 1, 0))
    b.ellipsoid("Chest", P(0, -0.08, 0.2), (0.15, 0.17, 0.2), wood, n=32, m=20)
    poll, nose = P(0, 0.04, 0.76), P(0, -0.40, 0.46)
    d = (nose - poll).normalized()
    up = V(0, d.z, -d.y)
    up = up if up.z > 0 else -up
    H = lambda t, x=0.0, k=0.0: poll.lerp(nose, t) + V(x, 0, 0) + up * k  # noqa: E731
    hk = [(0, 0.07, 0.08), (0.15, 0.12, 0.14), (0.35, 0.12, 0.14), (0.65, 0.085, 0.1), (0.88, 0.08, 0.09), (1, 0.05, 0.05)]
    b.tube("Head", [H(0), H(0.5), H(1)], lambda t: profile(hk, t), wood, n=32, m=30, up=up)
    b.ellipsoid("Jaw", H(0.3, 0, -0.08), (0.11, 0.13, 0.12), wood, n=32, m=20)
    b.ellipsoid("Lip", H(0.9, 0, -0.08), (0.06, 0.07, 0.035), wood)
    for s in (-1, 1):
        e = H(0.08, s * 0.065, 0.08)
        b.tube("Ear", [e, e + V(s * 0.01, -0.03, 0.1), e + V(s * 0.015, -0.07, 0.18)], lambda t: (lerp(0.04, 0.008, t), lerp(0.025, 0.008, t)), wood, n=12, m=8)
        b.ellipsoid("Eye", H(0.3, s * 0.115, 0.04), 0.025, wood)
        b.ellipsoid("Nostril", H(0.88, s * 0.07, 0.03), 0.025, wood)
    mane = [P(0, 0.08, 0.86), P(0, 0.22, 0.72), P(0, 0.28, 0.5), P(0, 0.29, 0.28), P(0, 0.25, 0.08)]
    b.tube("Mane", mane, lambda t: (0.05, 0.08 * (0.5 + 0.5 * math.sin(math.pi * min(1, t + 0.1)))), wood, n=16, m=60, up=(0, 1, 0.3),
           shape=lambda a, t: 1 + 0.06 * math.sin(t * 60))
    parts = b.objects[start:]
    kit.transform(b, start, Matrix.Rotation(math.radians(-40), 4, "Z"))
    _fuse(b, parts)
    parts[0].modifiers["Remesh"].voxel_size = 0.007
    parts[0].modifiers["Smooth"].iterations = 6


def pawn(b, pal, mood_name="idle"):
    wood = _begin(b, pal)
    z = _foot(b, pal, wood, 0.31, 0.24)
    _stem(b, wood, z, 0.58, 0.17, 0.09)
    turned(b, "Collar", [(0.55, 0.09), (0.59, 0.17), (0.62, 0.18), (0.65, 0.15), (0.68, 0.08)], wood, n=128, m=40)
    b.ellipsoid("Ball", (0, 0, 0.80), 0.15, wood, n=64, m=40)


def _lift(fn):
    # Sit on the same ground line as the other sets' bases.
    def build(b, pal, mood_name="idle"):
        fn(b, pal, mood_name)
        for o in bpy.context.scene.objects:
            if o.type == "MESH":
                o.location.z -= 0.16
    return build


CAST = {f.__name__: _lift(f) for f in (king, queen, rook, bishop, knight, pawn)}
