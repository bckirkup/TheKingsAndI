"""Lofted-mesh helpers for the single-piece realism study. Blender 5.x."""

from __future__ import annotations

import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

TAU = math.tau


def V(x, y=None, z=None):
    return Vector(x) if y is None else Vector((x, y, z))


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def gauss(x, c, w):
    d = (x - c) / w
    return math.exp(-d * d)


def profile(keys, t):
    """Catmull-Rom interpolation through (t, value...) keys."""
    if t <= keys[0][0]:
        return keys[0][1:]
    if t >= keys[-1][0]:
        return keys[-1][1:]
    i = 0
    while keys[i + 1][0] < t:
        i += 1
    p0 = keys[max(0, i - 1)]
    p1 = keys[i]
    p2 = keys[i + 1]
    p3 = keys[min(len(keys) - 1, i + 2)]
    h = p2[0] - p1[0]
    u = (t - p1[0]) / h
    out = []
    for k in range(1, len(p1)):
        m1 = (p2[k] - p0[k]) / (p2[0] - p0[0]) * h
        m2 = (p3[k] - p1[k]) / (p3[0] - p1[0]) * h
        u2, u3 = u * u, u * u * u
        out.append(
            (2 * u3 - 3 * u2 + 1) * p1[k]
            + (u3 - 2 * u2 + u) * m1
            + (-2 * u3 + 3 * u2) * p2[k]
            + (u3 - u2) * m2
        )
    return tuple(out)


def spline(points, n):
    """Resample a smooth curve through points into n samples."""
    pts = [V(p) for p in points]
    ext = [pts[0] * 2 - pts[1], *pts, pts[-1] * 2 - pts[-2]]
    dense = []
    steps = 12
    for i in range(1, len(ext) - 2):
        a, b, c, d = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for s in range(steps):
            u = s / steps
            dense.append(
                0.5
                * (
                    2 * b
                    + (c - a) * u
                    + (2 * a - 5 * b + 4 * c - d) * u * u
                    + (3 * b - a - 3 * c + d) * u * u * u
                )
            )
    dense.append(pts[-1])
    acc = [0.0]
    for p, q in zip(dense, dense[1:]):
        acc.append(acc[-1] + (q - p).length)
    total = acc[-1] or 1.0
    out, j = [], 0
    for i in range(n):
        target = total * i / (n - 1)
        while j < len(acc) - 2 and acc[j + 1] < target:
            j += 1
        seg = (acc[j + 1] - acc[j]) or 1.0
        out.append(dense[j].lerp(dense[j + 1], (target - acc[j]) / seg))
    return out


class Builder:
    """Collects meshes for one figure, grouped into named collections."""

    def __init__(self, detail):
        self.detail = detail
        self.collection = bpy.context.scene.collection
        self.root = None
        self.objects = []

    def group(self, name):
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
        self.collection = col

    def res(self, n):
        scale = {1: 0.45, 2: 0.7}.get(self.detail, 1.0)
        return max(6, int(n * scale))

    def mesh(self, name, verts, faces, mat, smooth_shade=True, subsurf=0, solid=0.0, mats=None, face_mats=None):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in verts], [], faces)
        me.update()
        for m in mats or [mat]:
            me.materials.append(m)
        if face_mats is not None:
            me.polygons.foreach_set("material_index", face_mats)
        if smooth_shade:
            me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        obj = bpy.data.objects.new(name, me)
        self.collection.objects.link(obj)
        if self.root is not None:
            obj.parent = self.root
        if solid:
            mod = obj.modifiers.new("Solidify", "SOLIDIFY")
            mod.thickness = solid
            mod.offset = -1.0
            mod.use_even_offset = True
        if subsurf:
            mod = obj.modifiers.new("Subsurf", "SUBSURF")
            mod.levels = subsurf
            mod.render_levels = subsurf
        self.objects.append(obj)
        return obj

    def grid(self, name, fn, nu, nv, mat, closed=False, cap0=False, cap1=False, flip=False, **kw):
        """fn(u, v) -> point, u and v in 0..1. Closed wraps around u."""
        cols = nu if closed else nu + 1
        verts = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(cols)]
        faces = []
        for j in range(nv):
            for i in range(nu):
                a = j * cols + i
                b = j * cols + (i + 1) % cols
                f = (a, b, b + cols, a + cols)
                faces.append(f[::-1] if flip else f)
        for use, row, rev in ((cap0, 0, True), (cap1, nv, False)):
            if not use:
                continue
            ring = [row * cols + i for i in range(cols)]
            c = sum((V(verts[k]) for k in ring), V(0, 0, 0)) / cols
            ci = len(verts)
            verts.append(c)
            for i in range(cols):
                f = (ci, ring[i], ring[(i + 1) % cols])
                if rev != flip:
                    f = f[::-1]
                faces.append(f)
        return self.mesh(name, verts, faces, mat, **kw)

    def tube(self, name, path, radius, mat, n=16, m=24, caps=True, up=(0, -1, 0), shape=None, subsurf=0):
        """Sweep along a path. radius(t) -> r or (rx, ry). ry lies toward `up`."""
        pts = spline(path, m + 1)
        upv = V(up)
        frames = []
        side = None
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, m)] - pts[max(i - 1, 0)]).normalized()
            if side is None:
                ref = upv if abs(upv.dot(t)) < 0.95 else V(1, 0, 0)
                side = ref.cross(t).normalized()
            else:
                side = (side - t * side.dot(t)).normalized()
            frames.append((p, side, t.cross(side)))

        def fn(u, v):
            p, s, w = frames[round(v * m)]
            r = radius(v) if callable(radius) else radius
            rx, ry = r if isinstance(r, tuple) else (r, r)
            a = u * TAU
            k = shape(a, v) if shape else 1.0
            return p + s * (math.cos(a) * rx * k) + w * (math.sin(a) * ry * k)

        return self.grid(name, fn, n, m, mat, closed=True, cap0=caps, cap1=caps, subsurf=subsurf)

    def ellipsoid(self, name, c, r, mat, rot=None, n=20, m=12, deform=None):
        c = V(c)
        if not isinstance(r, (tuple, list)):
            r = (r, r, r)
        M = rot if rot is not None else Matrix.Identity(3)

        def fn(u, v):
            a = u * TAU
            b = (v - 0.5) * math.pi * 0.999
            d = V(math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b))
            k = deform(d) if deform else 1.0
            return c + M @ V(d.x * r[0] * k, d.y * r[1] * k, d.z * r[2] * k)

        return self.grid(name, fn, n, m, mat, closed=True, cap0=True, cap1=True)

    def box(self, name, c, size, mat, bevel=0.004, rot=None):
        sx, sy, sz = (s / 2 for s in size)
        M = rot if rot is not None else Matrix.Identity(3)
        c = V(c)
        verts = [c + M @ V(x * sx, y * sy, z * sz) for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)]
        faces = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
        obj = self.mesh(name, verts, faces, mat, smooth_shade=False)
        if bevel:
            mod = obj.modifiers.new("Bevel", "BEVEL")
            mod.width = bevel
            mod.segments = 3
        return obj

    def ribbon(self, name, samples, mat, solid=0.004, across=4, closed=False):
        """samples: list of (left, right) edge points."""
        m = len(samples)
        nv = m if closed else m - 1

        def fn(u, v):
            left, right = samples[round(v * nv) % m]
            return V(left).lerp(V(right), u)

        return self.grid(name, fn, across, nv, mat, solid=solid)

    def empty(self, name, loc, rot=(0, 0, 0), scale=1.0):
        e = bpy.data.objects.new(name, None)
        self.collection.objects.link(e)
        e.location = loc
        e.rotation_euler = rot
        e.scale = (scale, scale, scale)
        if self.root is not None:
            e.parent = self.root
        return e


def facing(normal, twist=0.0):
    """Rotation taking +Z onto `normal`."""
    q = V(normal).normalized().to_track_quat("Z", "Y").to_matrix()
    return q @ Matrix.Rotation(twist, 3, "Z")


def frame(x_axis, z_axis):
    z = V(z_axis).normalized()
    x = V(x_axis)
    x = (x - z * x.dot(z)).normalized()
    y = z.cross(x)
    return Matrix((x, y, z)).transposed()


def image_from_array(name, arr):
    """arr: float (h, w) in 0..1, row 0 at the bottom."""
    h, w = arr.shape
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = arr[..., None]
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img
