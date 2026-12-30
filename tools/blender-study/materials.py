"""Procedural materials. Detail 1-2 use flat colour; detail 3 adds surface texture."""

from __future__ import annotations

import bpy


def srgb(hexstr):
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i : i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def _set(node, key, value):
    if key in node.inputs:
        node.inputs[key].default_value = value


class Palette:
    def __init__(self, detail):
        self.textured = detail >= 3
        self.blue = self.cloth("Wool_Blue", "#121c3a", "#1e2c52")
        self.red = self.cloth("Wool_Red", "#8e1216", "#ad221e")
        self.straw = self.cloth("Wool_Straw", "#b8a070", "#cbb688")
        self.white = self.cloth("Lace_White", "#cfc9ba", "#e2ddd0")
        self.gaiter = self.cloth("Gaiter_Black", "#1a1919", "#2a2827")
        self.stock = self.cloth("Stock_Red", "#8c1418", "#a82020")
        self.belt = self.leather("Belt_White", "#c8c1b0", 0.55)
        self.black = self.leather("Leather_Black", "#151312", 0.36)
        self.sling = self.leather("Leather_Sling", "#6a2e1a", 0.45)
        self.brass = self.metal("Brass", "#d9a441", 0.28)
        self.brass_dark = self.metal("Brass_Aged", "#8a6424", 0.42)
        self.steel = self.metal("Steel", "#9a9c9e", 0.32)
        self.iron = self.metal("Iron_Dark", "#4a4a4c", 0.4)
        self.wood = self.woodgrain("Walnut", "#4a2412", "#7a4224")
        self.base = self.woodgrain("Base_Ebony", "#1c120d", "#33221a", rough=0.3)
        self.skin = self.skinmat()
        self.lip = self.flat("Lip", "#8a4a42", 0.4)
        self.hair = self.hairmat("Hair_Powdered", "#8a8070", "#b3aa98")
        self.tache = self.hairmat("Moustache", "#1a120d", "#3a281b")
        self.eye = self.flat("Eye_White", "#c4b8a8", 0.15)
        self.iris = self.flat("Iris", "#3b2a1a", 0.1)
        self.dark = self.flat("Shadow", "#120c0a", 0.6)
        self.mouth = self.flat("Mouth", "#1c0807", 0.7)
        self.tongue = self.flat("Tongue", "#5a2420", 0.45)
        self.teeth = self.flat("Teeth", "#a89a80", 0.4)

    def tint(self, mat, color):
        _set(mat.node_tree.nodes.get("Principled BSDF"), "Base Color", (*color, 1))

    def _new(self, name, color, rough, metal=0.0):
        mat = bpy.data.materials.new(name)
        if mat.node_tree is None:
            mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        c = srgb(color)
        _set(bsdf, "Base Color", (*c, 1))
        _set(bsdf, "Roughness", rough)
        _set(bsdf, "Metallic", metal)
        mat.diffuse_color = (*c, 1)
        return mat, nt, bsdf

    def flat(self, name, color, rough=0.5, metal=0.0):
        return self._new(name, color, rough, metal)[0]

    def _noise(self, nt, scale, detail=4.0, stretch=(1, 1, 1)):
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = stretch
        nz = nt.nodes.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = scale
        nz.inputs["Detail"].default_value = detail
        nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
        nt.links.new(mp.outputs["Vector"], nz.inputs["Vector"])
        return nz.outputs["Fac"]

    def _ramp(self, nt, fac, a, b, lo=0.35, hi=0.65):
        r = nt.nodes.new("ShaderNodeValToRGB")
        r.color_ramp.elements[0].position = lo
        r.color_ramp.elements[0].color = (*srgb(a), 1)
        r.color_ramp.elements[1].position = hi
        r.color_ramp.elements[1].color = (*srgb(b), 1)
        nt.links.new(fac, r.inputs["Fac"])
        return r.outputs["Color"]

    def _bump(self, nt, bsdf, fac, strength, dist):
        b = nt.nodes.new("ShaderNodeBump")
        b.inputs["Strength"].default_value = strength
        b.inputs["Distance"].default_value = dist
        nt.links.new(fac, b.inputs["Height"])
        nt.links.new(b.outputs["Normal"], bsdf.inputs["Normal"])

    def _rough(self, nt, bsdf, fac, lo, hi):
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = 0.35
        mr.inputs["From Max"].default_value = 0.65
        mr.inputs["To Min"].default_value = lo
        mr.inputs["To Max"].default_value = hi
        nt.links.new(fac, mr.inputs["Value"])
        nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

    def cloth(self, name, a, b):
        mat, nt, bsdf = self._new(name, a, 0.85)
        if self.textured:
            nt.links.new(self._ramp(nt, self._noise(nt, 9), a, b, 0.3, 0.8), bsdf.inputs["Base Color"])
            self._bump(nt, bsdf, self._noise(nt, 420, 2), 0.35, 0.0008)
            _set(bsdf, "Sheen Weight", 0.2)
            _set(bsdf, "Sheen Roughness", 0.4)
            _set(bsdf, "Sheen Tint", (*srgb(b), 1))
            _set(bsdf, "Specular IOR Level", 0.3)
        return mat

    def leather(self, name, a, rough):
        mat, nt, bsdf = self._new(name, a, rough)
        if self.textured:
            self._rough(nt, bsdf, self._noise(nt, 30), rough - 0.1, rough + 0.12)
            self._bump(nt, bsdf, self._noise(nt, 260, 3), 0.25, 0.0008)
        return mat

    def metal(self, name, a, rough):
        mat, nt, bsdf = self._new(name, a, rough, 1.0)
        if self.textured:
            self._rough(nt, bsdf, self._noise(nt, 60), rough - 0.08, rough + 0.12)
        return mat

    def woodgrain(self, name, a, b, rough=0.38):
        mat, nt, bsdf = self._new(name, a, rough)
        if self.textured:
            fac = self._noise(nt, 40, 6, (1, 1, 0.08))
            nt.links.new(self._ramp(nt, fac, a, b), bsdf.inputs["Base Color"])
            _set(bsdf, "Coat Weight", 0.3)
            _set(bsdf, "Coat Roughness", 0.25)
        return mat

    def hairmat(self, name, a, b):
        mat, nt, bsdf = self._new(name, a, 0.55)
        if self.textured:
            fac = self._noise(nt, 500, 3, (1, 0.15, 1))
            nt.links.new(self._ramp(nt, fac, a, b), bsdf.inputs["Base Color"])
            self._bump(nt, bsdf, fac, 0.8, 0.0015)
        return mat

    def skinmat(self):
        mat, nt, bsdf = self._new("Skin", "#b07a5e", 0.48)
        if self.textured:
            attr = nt.nodes.new("ShaderNodeVertexColor")
            attr.layer_name = "tone"
            nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
            _set(bsdf, "Subsurface Weight", 0.25)
            _set(bsdf, "Subsurface Radius", (1.0, 0.35, 0.2))
            _set(bsdf, "Subsurface Scale", 0.006)
            self._bump(nt, bsdf, self._noise(nt, 900, 2), 0.15, 0.0004)
        self.skin_plain = self.flat("Skin_Plain", "#b07a5e", 0.48)
        if self.textured:
            p = self.skin_plain.node_tree.nodes.get("Principled BSDF")
            _set(p, "Subsurface Weight", 0.25)
            _set(p, "Subsurface Radius", (1.0, 0.35, 0.2))
            _set(p, "Subsurface Scale", 0.006)
        return mat
