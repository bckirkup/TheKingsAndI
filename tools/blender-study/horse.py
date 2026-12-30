"""A cavalry horse with saddle furniture. Faces -Y, hooves on z = 0."""

from __future__ import annotations

import math

from mathutils import Matrix

from meshkit import TAU, V, facing, lerp, profile, smooth

SADDLE = V(0, -0.02, 1.50)

# y, centre z, half width, half height
BARREL = [
    (-0.74, 1.22, 0.05, 0.08),
    (-0.68, 1.22, 0.17, 0.24),
    (-0.52, 1.20, 0.24, 0.33),
    (-0.25, 1.17, 0.26, 0.32),
    (0.05, 1.16, 0.27, 0.29),
    (0.32, 1.20, 0.26, 0.28),
    (0.55, 1.22, 0.26, 0.29),
    (0.72, 1.24, 0.19, 0.22),
    (0.80, 1.27, 0.05, 0.07),
]


def barrel(a, y, off=0.0):
    """a = 0 on the spine, +pi/2 on the +X flank."""
    z, w, h = profile(BARREL, y)
    return V((w + off) * math.sin(a), y, z + (h + off) * math.cos(a))


def _leg(b, coat, hoof, name, pts, radii):
    b.tube(name, pts, lambda t: profile(radii, t)[0], coat, n=16, m=30)
    end, prev = V(pts[-1]), V(pts[-2])
    d = (end - prev).normalized()
    b.tube(name + "Hoof", [end - d * 0.01, end + d * 0.08], lambda t: lerp(0.05, 0.068, t), hoof, n=16, m=3)


def _fuse(b, objs):
    """Melt overlapping body parts into one smooth hide."""
    import bpy
    if not objs:
        return
    gone = {o.name for o in objs[1:]}
    b.objects[:] = [o for o in b.objects if o.name not in gone]
    with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs, selected_editable_objects=objs):
        bpy.ops.object.join()
    body = objs[0]
    m = body.modifiers.new("Remesh", "REMESH")
    m.mode, m.voxel_size, m.use_smooth_shade = "VOXEL", 0.012, True
    s = body.modifiers.new("Smooth", "SMOOTH")
    s.factor, s.iterations = 0.8, 12


def build_horse(b, pal, coat, mane, cloth, trim, lift=0.0):
    """lift raises the near foreleg."""
    hoof = pal.iron
    first = len(b.objects)
    b.grid("HorseBody", lambda u, v: barrel(u * TAU, lerp(-0.74, 0.80, v)), 48, 60, coat, closed=True, cap0=True, cap1=True)

    # Neck and head.
    neck = [V(0, -0.45, 1.22), V(0, -0.66, 1.45), V(0, -0.80, 1.68), V(0, -0.90, 1.86)]
    nk = [(0, 0.2, 0.32), (0.4, 0.15, 0.24), (0.75, 0.11, 0.17), (1, 0.09, 0.12)]
    b.tube("HorseNeck", neck, lambda t: profile(nk, t), coat, n=28, m=24, up=(0, 0.6, 0.8))
    poll, nose = V(0, -0.90, 1.90), V(0, -1.30, 1.50)
    hd = (nose - poll).normalized()
    up = V(0, hd.z, -hd.y)  # toward the face
    if up.z < 0:
        up = -up
    hk = [(0, 0.06, 0.07), (0.12, 0.105, 0.13), (0.3, 0.11, 0.145), (0.55, 0.08, 0.1), (0.85, 0.068, 0.08), (0.95, 0.065, 0.075), (1, 0.03, 0.035)]
    H = lambda t, x=0.0, o=0.0: poll.lerp(nose, t) + V(x, 0, 0) + up * o  # noqa: E731
    b.tube("HorseHead", [H(0), H(0.5), H(1)], lambda t: profile(hk, t), coat, n=24, m=30, up=up)
    b.ellipsoid("HorseJaw", H(0.28, 0, -0.07), (0.1, 0.12, 0.12), coat)
    for s in (-1, 1):
        e = H(0.06, s * 0.06, 0.08)
        b.tube(f"HorseEar{s}", [e, e + V(s * 0.015, -0.01, 0.06), e + V(s * 0.025, -0.03, 0.12)], lambda t: (profile([(0, 0.025), (0.4, 0.032), (1, 0.004)], t)[0], 0.014), coat, n=10, m=8)
        b.ellipsoid(f"HorseEye{s}", H(0.27, s * 0.1, 0.04), 0.022, pal.dark)
        b.ellipsoid(f"HorseNostril{s}", H(0.9, s * 0.05, 0.035), (0.012, 0.022, 0.018), pal.dark)
        # Bridle.
        b.tube(f"Cheek{s}", [H(0.08, s * 0.1, 0.02), H(0.3, s * 0.118, 0.0), H(0.6, s * 0.088, -0.01), H(0.82, s * 0.078, -0.03)], 0.01, pal.black, n=6, m=12)
        b.ellipsoid(f"Bit{s}", H(0.82, s * 0.08, -0.03), 0.022, pal.brass)
    for t, nm in ((0.72, "Noseband"), (0.14, "Browband")):
        w, h = profile(hk, t)
        c = H(t)
        b.grid(nm, lambda u, v, c=c, w=w, h=h: c + V((w + 0.008) * math.cos(u * TAU), 0, 0) + up * ((h + 0.008) * math.sin(u * TAU)) + hd * (v * 0.03), 24, 1, pal.black, closed=True, solid=0.006)

    # Mane and tail.
    crest = [V(0, -0.86, 1.99), V(0, -0.72, 1.86), V(0, -0.56, 1.68), V(0, -0.40, 1.53)]
    taper = lambda t: 0.3 + 0.7 * math.sin(math.pi * t) ** 0.5  # noqa: E731
    b.tube("Mane", crest, lambda t: (0.045 * taper(t), 0.05 * taper(t)), mane, n=14, m=40, up=(0, 0.6, 0.8), shape=lambda a, t: 1 + 0.1 * math.sin(a * 5))
    hang = [p + V(0.05 + 0.03 * i, -0.02, -0.06) for i, p in enumerate(crest)]
    b.tube("ManeFall", hang, lambda t: (0.03 * taper(t), 0.08 * taper(t)), mane, n=24, m=40, up=(0, 0.6, 0.8), shape=lambda a, t: 1 + 0.15 * math.sin(a * 6 + t * 6))
    for i in range(7):
        a = i / 7 * TAU
        o = V(math.cos(a), math.sin(a), 0)
        end = 0.45 + 0.06 * math.sin(i * 2.3)
        b.tube(f"Tail{i}", [V(0, 0.74, 1.38), V(0, 0.90, 1.30) + o * 0.03, V(0, 0.97, 0.95) + o * 0.06, V(0, 0.95, end) + o * 0.06],
               lambda t: profile([(0, 0.035), (0.5, 0.05), (1, 0.012)], t)[0], mane, n=10, m=24)

    fore = [(0, 0.12), (0.25, 0.09), (0.45, 0.065), (0.58, 0.06), (0.72, 0.046), (0.88, 0.052), (1, 0.048)]
    hind = [(0, 0.16), (0.25, 0.125), (0.45, 0.08), (0.6, 0.062), (0.74, 0.047), (0.88, 0.052), (1, 0.048)]
    for s in (-1, 1):
        x = s * 0.14
        if s > 0 and lift > 0:
            k = lift
            pts = [(x, -0.50, 1.15), (x, -0.52 - 0.08 * k, 0.85), (x, -0.52 - 0.30 * k, 0.50 + 0.18 * k), (x, -0.52 - 0.20 * k, 0.18 + 0.22 * k), (x, -0.55 - 0.12 * k, 0.08 + 0.25 * k)]
        else:
            pts = [(x, -0.50, 1.15), (x, -0.50, 0.85), (x, -0.52, 0.50), (x, -0.52, 0.18), (x, -0.55, 0.08)]
        _leg(b, coat, hoof, f"Fore{s}", pts, fore)
        x = s * 0.15
        dy = 0.08 * s
        _leg(b, coat, hoof, f"Hind{s}", [(x, 0.52, 1.22), (x, 0.42 + dy, 0.92), (x, 0.66 + dy, 0.56), (x, 0.62 + dy, 0.18), (x, 0.59 + dy, 0.08)], hind)
        b.ellipsoid(f"Haunch{s}", (s * 0.15, 0.52, 1.15), (0.13, 0.24, 0.27), coat, n=24, m=16)
        b.ellipsoid(f"Shoulder{s}", (s * 0.14, -0.52, 1.15), (0.11, 0.18, 0.25), coat, n=24, m=16)

    _fuse(b, [o for o in b.objects[first:] if o.data.materials[0] == coat and "Ear" not in o.name])

    # Shabraque with pointed rear corners, and saddle.
    def shab(u, v, grow=0.0, off=0.018):
        a = lerp(-1.75, 1.75, u)
        side = abs(a) / 1.75
        y0 = -0.36 - grow
        y1 = 0.36 + 0.16 * side ** 2 + grow
        aa = a * (1 + grow * 2) * lerp(0.9, 1.0, v)
        p = barrel(aa, lerp(y0, y1, v), off)
        p.x += math.copysign(0.05 * smooth(0.3, 0.55, p.y) * side, p.x)
        return p
    b.grid("ShabraqueTrim", lambda u, v: shab(u, v, 0.03, 0.014), 40, 20, trim, solid=0.008)
    b.grid("Shabraque", shab, 40, 20, cloth, solid=0.008)
    b.ellipsoid("Saddle", SADDLE + V(0, 0, -0.02), (0.2, 0.26, 0.07), pal.sling)
    b.ellipsoid("Cantle", SADDLE + V(0, 0.22, 0.04), (0.17, 0.05, 0.08), pal.sling)
    b.tube("Valise", [(-0.22, 0.38, 1.55), (0.22, 0.38, 1.55)], lambda t: 0.06 + 0.015 * math.sin(math.pi * t), cloth, n=20, m=8)
    for s in (-1, 1):
        b.ellipsoid(f"ValiseEnd{s}", (s * 0.222, 0.38, 1.55), (0.05, 0.05, 0.008), trim, rot=facing((s, 0, 0)))
    return H(0.82, 0, -0.03)
