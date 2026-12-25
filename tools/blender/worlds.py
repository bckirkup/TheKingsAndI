"""World palettes and builders. One camera serves every world."""

from __future__ import annotations

from figures import build_figure
from geom import hex_rgb
from staunton import build_staunton

WORLDS = (
    "classic_staunton",
    "classic_purist",
    "regimental_1776",
    "military",
    "medieval",
    "corporate",
)

PALETTES = {
    "classic_staunton": {
        "white": hex_rgb("#efe4cc"),
        "black": hex_rgb("#2a2118"),
        "trim_w": hex_rgb("#c4a36a"),
        "trim_b": hex_rgb("#8a7040"),
        "accent": hex_rgb("#d8c48a"),
    },
    "classic_purist": {
        "white": hex_rgb("#f3eee4"),
        "black": hex_rgb("#1c1c1c"),
        "trim_w": hex_rgb("#d0c8b8"),
        "trim_b": hex_rgb("#4a4a4a"),
        "accent": hex_rgb("#b8b0a0"),
    },
    "regimental_1776": {
        "white": hex_rgb("#d9c7a0"),
        "black": hex_rgb("#6a1f1c"),
        "trim_w": hex_rgb("#2f4d7a"),
        "trim_b": hex_rgb("#c4a35a"),
        "accent": hex_rgb("#c4a35a"),
        "metal": hex_rgb("#8a8478"),
        "skin_w": hex_rgb("#e2c2a0"),
        "skin_b": hex_rgb("#c49a78"),
    },
    "military": {
        "white": hex_rgb("#c5c0a8"),
        "black": hex_rgb("#2c3a2a"),
        "trim_w": hex_rgb("#3d4a32"),
        "trim_b": hex_rgb("#8a9a6a"),
        "accent": hex_rgb("#d4a017"),
        "metal": hex_rgb("#6e7568"),
        "skin_w": hex_rgb("#ddb892"),
        "skin_b": hex_rgb("#b88868"),
    },
    "medieval": {
        "white": hex_rgb("#d8c8a4"),
        "black": hex_rgb("#3a2030"),
        "trim_w": hex_rgb("#7a1f2b"),
        "trim_b": hex_rgb("#c4a35a"),
        "accent": hex_rgb("#c4a35a"),
        "metal": hex_rgb("#9aa0a8"),
        "skin_w": hex_rgb("#e0c0a0"),
        "skin_b": hex_rgb("#c09878"),
    },
    "corporate": {
        "white": hex_rgb("#d8dde6"),
        "black": hex_rgb("#1c2430"),
        "trim_w": hex_rgb("#2b4c7e"),
        "trim_b": hex_rgb("#8aa0c0"),
        "accent": hex_rgb("#c45c26"),
        "metal": hex_rgb("#6a7380"),
        "skin_w": hex_rgb("#e4c4a8"),
        "skin_b": hex_rgb("#b89070"),
    },
}


def build_world_piece(world: str, role: str, side: str, mood: str) -> None:
    palette = PALETTES[world]
    if world == "classic_staunton":
        build_staunton(role, side, mood, palette, ornate=True)
    elif world == "classic_purist":
        build_staunton(role, side, mood, palette, ornate=False)
    elif world == "regimental_1776":
        build_figure(role, side, mood, palette, kit="1776")
    elif world == "military":
        build_figure(role, side, mood, palette, kit="military")
    elif world == "medieval":
        build_figure(role, side, mood, palette, kit="medieval")
    elif world == "corporate":
        build_figure(role, side, mood, palette, kit="corporate")
    else:
        raise ValueError(f"unknown world {world}")
