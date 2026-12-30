"""A base suited to each set. The top surface is at z = 0; radius is about 0.42 * scale."""

from __future__ import annotations

import math

from mathutils import Matrix

from meshkit import TAU, V, lerp
from wardrobe import lathe, rod, textured


def shell_case(b, pal, scale=1.0):
    """Military: a slice of battlefield earth on the brass rim of a shell case."""
    R = 0.42 * scale
    brass = pal.metal("Case_Brass", "#b08a3e", 0.35)
    earth = textured(pal, "Earth", "#3a2c1e", "#6a5638", 0.95, 10, 1.0)
    grass = pal.flat("Grass", "#4e5a26", 0.9)
    lathe(b, "CaseRim", [(-0.16, R * 1.04), (-0.125, R * 1.04), (-0.12, R * 0.98), (-0.10, R * 0.98)], brass, m=1)
    rough = lambda a, z: 1 + 0.02 * math.sin(a * 7 + z * 40) + 0.012 * math.sin(a * 17 - z * 60)  # noqa: E731
    lathe(b, "Earth", [(-0.11, R * 0.97), (-0.05, R), (-0.015, R * 0.99), (0.0, R * 0.95)], earth, m=3, mod=rough)
    for i in range(int(16 * scale)):
        a = i * 2.4
        d = R * (0.66 + 0.24 * ((i * 0.37) % 1))
        s = 0.015 + 0.015 * ((i * 0.61) % 1)
        c = V(d * math.cos(a), d * math.sin(a), 0.0)
        if i % 2:
            b.ellipsoid("Clod", c, (s * 1.3, s, s * 0.6), earth, n=10, m=6)
        else:
            for k in range(7):
                q = k / 7 * TAU + i
                o = V(math.cos(q), math.sin(q), 0)
                b.tube("Blade", [c + o * 0.01, c + o * 0.03 + V(0, 0, 0.04 + 0.02 * (k % 3))], lambda t: lerp(0.007, 0.001, t), grass, n=4, m=2)


def stone(b, pal, scale=1.0):
    """Medieval: a round course of castle masonry."""
    R = 0.42 * scale
    rock = textured(pal, "Stone", "#5e5a54", "#8e887e", 0.9, 8, 0.8)
    mortar = pal.flat("Mortar", "#2e2b28", 1.0)
    lathe(b, "Mortar", [(-0.18, R * 0.96), (-0.004, R * 0.96)], mortar, m=1)
    n = int(12 * scale)
    for row, (z0, z1) in enumerate(((-0.18, -0.095), (-0.09, -0.03))):
        for i in range(n):
            a0 = (i + 0.5 * row) / n * TAU
            a1 = a0 + TAU / n - 0.012 / R
            b.grid("Block", lambda u, v, a0=a0, a1=a1, z0=z0, z1=z1: V(R * math.cos(lerp(a0, a1, u)), R * math.sin(lerp(a0, a1, u)), lerp(z0, z1, v)), 6, 1, rock, solid=0.03)
    lathe(b, "Coping", [(-0.03, R * 1.03), (-0.008, R * 1.03), (0.0, R * 1.0)], rock, m=1)
    # Flagstone joints.
    for i in range(6):
        a = i / 6 * TAU + 0.3
        b.box("Joint", (R * 0.6 * math.cos(a), R * 0.6 * math.sin(a), 0.0), (R * 0.75, 0.008, 0.003), mortar, 0, Matrix.Rotation(a, 3, "Z"))


def coins(b, pal, scale=1.0):
    """Corporate: a short stack of reeded gold coins."""
    R = 0.42 * scale
    gold = pal.metal("Coin_Gold", "#c8962e", 0.32)
    deep = pal.metal("Coin_Deep", "#8a6220", 0.4)
    reeds = int(90 * scale)
    for i, (dx, dy) in enumerate(((0.0, 0.0), (0.018, -0.01), (-0.012, 0.012), (0.0, 0.0))):
        z0 = -0.16 + i * 0.04
        c = (dx, dy, 0)
        lathe(b, "Coin", [(z0, R * 0.985), (z0 + 0.005, R), (z0 + 0.035, R), (z0 + 0.04, R * 0.985)], gold, c, n=reeds * 4, m=1,
              mod=lambda a, z: 1 + 0.006 * math.cos(a * reeds))
        lathe(b, "CoinGap", [(z0 - 0.001, R * 0.97), (z0 + 0.002, R * 0.99)], deep, c, m=1)
    lathe(b, "CoinField", [(-0.002, R * 0.88), (0.0015, R * 0.88)], deep, m=1)
    for i in range(48):
        a = i / 48 * TAU
        b.ellipsoid("Bead", (R * 0.82 * math.cos(a), R * 0.82 * math.sin(a), 0.002), (0.008, 0.008, 0.004), gold, n=8, m=4)


def chips(b, pal, scale=1.0):
    """Victorian club: a stack of gaming chips."""
    R = 0.42 * scale
    colors = [("#7a1418", "#d8d0bc"), ("#1c3a2a", "#d8d0bc"), ("#7a1418", "#d8d0bc")]
    for i, (body, spot) in enumerate(colors):
        m, w = pal.flat("Chip", body, 0.45), pal.flat("ChipSpot", spot, 0.45)
        z0 = -0.15 + i * 0.05
        c = V(0.012 * math.sin(i * 2.5) * (i < 2), 0.01 * math.cos(i * 2.5) * (i < 2), 0)
        lathe(b, "Chip", [(z0, R * 0.99), (z0 + 0.005, R), (z0 + 0.045, R), (z0 + 0.05, R * 0.99)], m, c, m=1)
        for k in range(8):
            a0 = (k + 0.37 * i) / 8 * TAU
            b.grid("Spot", lambda u, v, a0=a0, z0=z0, c=c: c + V((R + 0.002) * math.cos(a0 + u * 0.3), (R + 0.002) * math.sin(a0 + u * 0.3), z0 + 0.004 + v * 0.042), 6, 1, w)
            if i == 2:
                b.grid("TopSpot", lambda u, v, a0=a0: V(lerp(R * 0.8, R * 0.99, v) * math.cos(a0 + u * 0.3), lerp(R * 0.8, R * 0.99, v) * math.sin(a0 + u * 0.3), 0.002), 6, 1, w, flip=True)
    lathe(b, "Inlay", [(-0.002, R * 0.68), (0.002, R * 0.68)], pal.flat("Inlay", "#cfc4a8", 0.5), m=1)
    rod(b, "InlayCore", (0, 0, 0), (0, 0, 0.003), R * 0.6, pal.flat("InlayCore", "#7a1418", 0.5), 64)
