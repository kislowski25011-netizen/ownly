"""The little street of the deliveries page and of the landing page, built and rendered with Blender's Python module.

It is seen from the side without perspective, so the van can be moved along it as a flat picture and always fits.
How to run it and what comes out: docs/design/film.md
"""

import math
import os
import random
import sys
import time

import bpy  # isort: skip (bmesh only exists once bpy is loaded)
import bmesh
from mathutils import Quaternion, Vector

LAYER, OUT, SCALE, SAMPLES = sys.argv[1], sys.argv[2], float(sys.argv[3]), int(sys.argv[4])
FROM, TO = (float(v) for v in (sys.argv[5] if len(sys.argv) > 5 else "0,108").split(","))
EVENING = os.environ.get("EVENING") == "1"
PITCH = math.radians(13)
# What the picture shows from bottom to top, in metres on the picture plane.
LOW, HIGH = -1.75, 8.65
# Where the van drives, and where it can stop. The same numbers are in src/features/tracking/street.ts.
LANE = -1.9

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
objects = bpy.context.collection.objects


def rgb(code, alpha=1):
    def linear(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return tuple(linear(int(code[i : i + 2], 16) / 255) for i in (1, 3, 5)) + (alpha,)


def material(name, colour, rough=0.6, metal=0.0, coat=0.0, bump=0.0, scale=30.0, vary=0.0, glow=0.0, through=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = rgb(colour)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    if glow:
        b.inputs["Emission Color"].default_value = rgb(colour)
        b.inputs["Emission Strength"].default_value = glow
    if through:
        t = nodes.new("ShaderNodeBsdfTranslucent")
        t.inputs[0].default_value = rgb(colour)
        mix = nodes.new("ShaderNodeMixShader")
        mix.inputs[0].default_value = through
        links.new(b.outputs[0], mix.inputs[1])
        links.new(t.outputs[0], mix.inputs[2])
        links.new(mix.outputs[0], nodes["Material Output"].inputs[0])
    if bump or vary:
        where = nodes.new("ShaderNodeNewGeometry")
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = scale
        noise.inputs["Detail"].default_value = 6
        links.new(where.outputs["Position"], noise.inputs["Vector"])
        if bump:
            node = nodes.new("ShaderNodeBump")
            node.inputs["Strength"].default_value = bump
            node.inputs["Distance"].default_value = 0.02
            links.new(noise.outputs[0], node.inputs["Height"])
            links.new(node.outputs[0], b.inputs["Normal"])
        if vary:
            wide = nodes.new("ShaderNodeTexNoise")
            wide.inputs["Scale"].default_value = scale * 0.06
            wide.inputs["Detail"].default_value = 7
            links.new(where.outputs["Position"], wide.inputs["Vector"])
            ramp = nodes.new("ShaderNodeValToRGB")
            full = rgb(colour)
            ramp.color_ramp.elements[0].position = 0.3
            ramp.color_ramp.elements[1].position = 0.7
            ramp.color_ramp.elements[0].color = tuple(c * (1 - vary) for c in full[:3]) + (1,)
            ramp.color_ramp.elements[1].color = full
            links.new(wide.outputs[0], ramp.inputs[0])
            links.new(ramp.outputs[0], b.inputs["Base Color"])
    return m


LIT = 5.0 if EVENING else 0.0
M = {
    "asphalt": material("asphalt", "#8b9099", 0.9, bump=0.3, scale=30, vary=0.1),
    "line": material("line", "#f4f3ee", 0.8),
    "pave": material("pave", "#d6d1c7", 0.85, bump=0.25, scale=20, vary=0.1),
    "curb": material("curb", "#e4e0d7", 0.8, bump=0.15),
    "grass": material("grass", "#93ab74", 1, bump=1, scale=16, vary=0.25),
    "white": material("white", "#f5f3ee", 0.85, bump=0.25, scale=14, vary=0.04),
    "sand": material("sand", "#e6d3b4", 0.85, bump=0.25, scale=14, vary=0.05),
    "blue": material("blue", "#b9c8d6", 0.85, bump=0.25, scale=14, vary=0.05),
    "rose": material("rose", "#dba48c", 0.85, bump=0.3, scale=14, vary=0.08),
    "stone": material("stone", "#dcd7cb", 0.75, bump=0.2, scale=18, vary=0.08),
    "hall": material("hall", "#e8ebee", 0.45),
    "rib": material("rib", "#dde1e6", 0.45),
    "roof": material("roof", "#a4553d", 0.75, bump=0.2, scale=12, vary=0.18),
    "slate": material("slate", "#59626e", 0.7, bump=0.2, scale=12, vary=0.15),
    "green": material("green", "#08543d", 0.35, coat=0.4),
    "leafgreen": material("leafgreen", "#0a7350", 0.4),
    "frame": material("frame", "#fbfaf7", 0.5),
    "glass": material("glass", "#ffc98a" if EVENING else "#7d93a8", 0.12, coat=0.6, glow=LIT * 0.26),
    "dim": material("dim", "#33435c" if EVENING else "#8399ad", 0.12, coat=0.6),
    "inside": material("inside", "#f0c58e" if EVENING else "#5c5348", 0.8, glow=LIT * 0.16),
    "lamp": material("lamp", "#ffd9a0" if EVENING else "#fff6e4", 0.4, glow=LIT * 3 + 0.2),
    "brass": material("brass", "#c79a4b", 0.28, metal=1),
    "steel": material("steel", "#9aa3ad", 0.35, metal=0.8),
    "iron": material("iron", "#2b3138", 0.5),
    "wood": material("wood", "#a87a4c", 0.7, bump=0.2, scale=20, vary=0.2),
    "kraft": material("kraft", "#cfa069", 0.8, bump=0.1, scale=40, vary=0.08),
    "tape": material("tape", "#0a7350", 0.35),
    "paper": material("paper", "#ffffff", 0.7),
    "bark": material("bark", "#77614c", 0.95, bump=0.5),
    "leaf": material("leaf", "#6f9455", 0.6, through=0.35),
    "leaf2": material("leaf2", "#8fae68", 0.6, through=0.35),
    "leaf3": material("leaf3", "#567c4c", 0.6, through=0.3),
    "pot": material("pot", "#d9d3c7", 0.75, bump=0.2),
    "bloom": material("bloom", "#f3efe6", 0.7, through=0.3),
    "sign": material("sign", "#2456c4", 0.4),
    "far": material("far", "#c3d0c0", 1),
    "far2": material("far2", "#d8e0d9", 1),
    # The van
    "paint": material("paint", "#f8f8f6", 0.22, coat=0.8),
    "seam": material("seam", "#a9afb7", 0.6),
    "trim": material("trim", "#30363d", 0.55),
    "window": material("window", "#26313d", 0.06, coat=1),
    "tyre": material("tyre", "#24272b", 0.85, bump=0.2),
    "rim": material("rim", "#d5d9de", 0.3, metal=0.75),
    "light": material("light", "#fff3d6", 0.15, coat=1, glow=9 if EVENING else 0.5),
    "tail": material("tail", "#c8281e", 0.25, coat=0.8, glow=3 if EVENING else 0),
    "cargo": material("cargo", "#d9dce0", 0.8, glow=0.5 if EVENING else 0),
}


def finish(o, m, bevel=0.0, steps=3, parent=None):
    o.data.materials.append(M[m])
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width, mod.segments, mod.limit_method = bevel, steps, "ANGLE"
        for p in o.data.polygons:
            p.use_smooth = True
        o.modifiers.new("normals", "WEIGHTED_NORMAL")
    if parent:
        o.parent = parent
    return o


def link(form, place, turn=(0, 0, 0)):
    """Blender's own operators get slow with many objects, so the shapes are made without them."""
    mesh = bpy.data.meshes.new("shape")
    form.to_mesh(mesh)
    form.free()
    o = bpy.data.objects.new("shape", mesh)
    objects.link(o)
    o.location, o.rotation_euler = place, turn
    return o


def box(x, y, z, w, d, h, m, bevel=0.02, parent=None):
    """x and y name the middle, z the lower edge."""
    form = bmesh.new()
    bmesh.ops.create_cube(form, size=1)
    bmesh.ops.scale(form, vec=(w, d, h), verts=form.verts)
    o = link(form, (x, y, z + h / 2))
    return finish(o, m, bevel, parent=parent)


def prism(outline, y, depth, m, bevel=0.02, parent=None):
    """An outline in the x-z plane, pulled along y."""
    n = len(outline)
    form = bmesh.new()
    points = [form.verts.new((x, y + s * depth / 2, z)) for s in (-1, 1) for x, z in outline]
    form.faces.new(points[:n])
    form.faces.new(points[n:])
    for i in range(n):
        form.faces.new((points[i], points[i + n], points[(i + 1) % n + n], points[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(form, faces=form.faces)
    o = link(form, (0, 0, 0))
    return finish(o, m, bevel, parent=parent)


def rod(x, y, z, r, length, m, axis="z", parent=None, bevel=0.0, sides=48):
    turn = {"z": (0, 0, 0), "y": (math.pi / 2, 0, 0), "x": (0, math.pi / 2, 0)}[axis]
    form = bmesh.new()
    bmesh.ops.create_cone(form, cap_ends=True, segments=sides, radius1=r, radius2=r, depth=length)
    o = link(form, (x, y, z), turn)
    finish(o, m, bevel, 3, parent)
    for p in o.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    return o


def ball(x, y, z, r, m, squash=1.0):
    form = bmesh.new()
    bmesh.ops.create_uvsphere(form, u_segments=40, v_segments=20, radius=r)
    o = link(form, (x, y, z))
    o.scale[2] = squash
    finish(o, m)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def parcel(x, y, z, w=0.5, d=0.4, h=0.36, turn=0.0, parent=None):
    root = bpy.data.objects.new("parcel", None)
    objects.link(root)
    root.location, root.rotation_euler[2] = (x, y, z), math.radians(turn)
    if parent:
        root.parent = parent
    box(0, 0, 0, w, d, h, "kraft", 0.012, root)
    box(0, 0, h - 0.002, w * 1.002, d * 0.16, 0.008, "tape", 0, root)
    box(0, -d / 2 - 0.002, h * 0.72, w * 0.16 if w < d else d * 0.16, 0.006, h * 0.28, "tape", 0, root)
    box(w * 0.2, -d / 2 - 0.003, h * 0.2, w * 0.36, 0.006, h * 0.3, "paper", 0, root)
    return root


LEAF = [Vector(v) for v in ((0, 0, 0), (0.5, 0.26, 0.05), (1, 0, -0.08), (0.5, -0.26, 0.05), (0.5, 0, -0.03))]
LEAF_FACES = ((0, 4, 1), (1, 4, 2), (2, 4, 3), (3, 4, 0))


def foliage(x, y, z, rx, rz, count, size, rng, kinds=(0, 0, 1, 2)):
    """Leaves in a round crown made of several smaller clouds."""
    clouds = [(x, y, z, rx * 0.72, rz * 0.72)]
    for _ in range(9):
        a, e = rng.uniform(0, math.tau), rng.uniform(-0.5, 1.2)
        clouds.append((x + math.cos(a) * math.cos(e) * rx * 0.55, y + math.sin(a) * math.cos(e) * rx * 0.55, z + math.sin(e) * rz * 0.6, rx * rng.uniform(0.38, 0.52), rz * rng.uniform(0.34, 0.48)))
    points, faces, colours = [], [], []
    for _ in range(count):
        cx, cy, cz, r, h = rng.choice(clouds)
        d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized()
        reach = rng.uniform(0.78, 1.04)
        middle = Vector((cx + d.x * r * reach, cy + d.y * r * reach, cz + d.z * h * reach))
        way = (d + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.9, 0.5))) * 0.8).normalized()
        turn = way.to_track_quat("X", "Z") @ Quaternion((1, 0, 0), rng.uniform(-1, 1))
        wide = size * rng.uniform(0.7, 1.2)
        first = len(points)
        points += [middle + turn @ (v * wide) for v in LEAF]
        faces += [tuple(first + i for i in f) for f in LEAF_FACES]
        colours += [rng.choice(kinds)] * len(LEAF_FACES)
    mesh = bpy.data.meshes.new("leaves")
    mesh.from_pydata(points, [], faces)
    for name in ("leaf", "leaf2", "leaf3"):
        mesh.materials.append(M[name])
    mesh.polygons.foreach_set("material_index", colours)
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    objects.link(bpy.data.objects.new("leaves", mesh))


def tree(x, y, height, wide, seed, count=2600):
    rng = random.Random(seed)
    rod(x, y, height * 0.27, 0.085, height * 0.54, "bark", bevel=0)
    for a in (0.5, 2.4, 4.3):
        limb = rod(x + math.cos(a) * wide * 0.16, y + math.sin(a) * 0.2, height * 0.55, 0.04, height * 0.3, "bark")
        limb.rotation_euler = (math.sin(a) * -0.5, math.cos(a) * 0.5, 0)
    foliage(x, y, height * 0.7, wide / 2, height * 0.31, count, 0.24, rng)


def bush(x, y, wide, high, seed, count=700, kinds=(0, 1, 2), base=0.0):
    foliage(x, y, base + high * 0.45, wide / 2, high * 0.55, count, 0.15, random.Random(seed), kinds)


def window(x, y, z, w, h, lit=True, sill=True, bars=True):
    """Stands on a wall whose face is at y."""
    box(x, y + 0.03, z, w + 0.16, 0.1, h + 0.16, "frame", 0.012).location.z -= 0.08
    box(x, y - 0.025, z, w, 0.02, h, "glass" if lit else "dim", 0)
    if bars:
        box(x, y - 0.045, z, 0.045, 0.03, h, "frame", 0.006)
        box(x, y - 0.045, z + h * 0.62, w, 0.03, 0.045, "frame", 0.006)
    if sill:
        box(x, y - 0.08, z - 0.15, w + 0.3, 0.2, 0.07, "stone", 0.012)


def door(x, y, z, w, h, m="green", pane=True):
    box(x, y + 0.02, z, w + 0.2, 0.1, h + 0.1, "frame", 0.012)
    box(x, y - 0.04, z, w, 0.05, h, m, 0.01)
    for s in (-1, 1):
        for low, high in ((0.12, 0.36), (0.46, 0.9)):
            if pane and high > 0.8:
                box(x + s * w * 0.235, y - 0.068, z + h * 0.62, w * 0.3, 0.02, h * 0.28, "glass", 0.004)
                box(x + s * w * 0.235, y - 0.07, z + h * 0.42, w * 0.34, 0.02, h * 0.14, m, 0.012)
            else:
                box(x + s * w * 0.235, y - 0.07, z + h * low, w * 0.34, 0.02, h * (high - low), m, 0.012)
    ball(x - w * 0.4, y - 0.1, z + h * 0.46, 0.04, "brass")


def gable(x, y, w, d, wall, rise, m, roof, over=0.28):
    """A house with its gable to the street. y is the front."""
    half = w / 2
    prism([(x - half, 0), (x + half, 0), (x + half, wall), (x, wall + rise), (x - half, wall)], y + d / 2, d, m, 0.015)
    lean = math.atan2(rise, half)
    run = math.hypot(rise, half) + over
    for s in (-1, 1):
        o = box(0, 0, -0.06, run, d + over, 0.12, roof, 0.02)
        o.rotation_euler[1] = s * lean
        mid = run / 2 - 0.02
        o.location = (x + s * math.cos(lean) * mid, y + d / 2 - over / 2, wall + rise - math.sin(lean) * mid + 0.09)


def eaves(x, y, w, d, wall, rise, m, roof, over=0.25):
    """A house with its long roof to the street."""
    box(x, y + d / 2, 0, w, d, wall, m, 0.015)
    lean = math.atan2(rise, d / 2)
    run = math.hypot(rise, d / 2) + over
    prism([(x - w / 2, wall - 0.01), (x + w / 2, wall - 0.01), (x + w / 2, wall + 0.02), (x - w / 2, wall + 0.02)], y + d / 2, d, m, 0)
    for s in (-1, 1):
        o = box(0, 0, -0.06, w + 0.16, run, 0.12, roof, 0.02)
        o.rotation_euler[0] = -s * lean
        mid = run / 2 - 0.02
        o.location = (x, y + d / 2 + s * math.cos(lean) * mid, wall + rise - math.sin(lean) * mid + 0.07)
    box(x, y - over * 0.9, wall - 0.1, w + 0.2, 0.1, 0.08, "frame", 0.02)


def chimney(x, y, z):
    box(x, y, z, 0.42, 0.42, 0.95, "white", 0.02)
    box(x, y, z + 0.95, 0.52, 0.52, 0.08, "slate", 0.02)


def street_lamp(x, y=2.35, high=4.1):
    rod(x, y, high / 2, 0.045, high, "iron")
    rod(x, y, 0.25, 0.08, 0.5, "iron", bevel=0.01)
    arm = rod(x + 0.3, y, high, 0.03, 0.62, "iron", "x")
    arm.location.z -= 0.02
    box(x + 0.62, y, high - 0.1, 0.42, 0.2, 0.09, "iron", 0.03)
    box(x + 0.62, y, high - 0.125, 0.32, 0.13, 0.03, "lamp", 0.01)
    if EVENING:
        glow(x + 0.62, y - 0.2, high - 0.35, 150)


def glow(x, y, z, energy, size=0.12, colour=(1, 0.66, 0.34)):
    data = bpy.data.lights.new("glow", "POINT")
    data.energy, data.color, data.shadow_soft_size = energy, colour, size
    o = bpy.data.objects.new("glow", data)
    objects.link(o)
    o.location = (x, y, z)


def planter(x, y, seed, high=0.9):
    form = bmesh.new()
    bmesh.ops.create_cone(form, cap_ends=True, segments=64, radius1=0.17, radius2=0.24, depth=0.42)
    finish(link(form, (x, y, 0.33)), "pot", 0.02)
    bush(x, y, 0.8, high, seed, 520, base=0.45)


FACE = 3.9  # where the walls begin


def ground():
    start, end = -14.0, 122.0
    mid, long = (start + end) / 2, end - start
    box(mid, -1.0, -0.3, long, 6.0, 0.3, "asphalt", 0)
    box(mid, 4.2, -0.3, long, 4.2, 0.42, "pave", 0)
    box(mid, 9, -0.3, long, 6, 0.44, "grass", 0)
    box(mid, 2.1, -0.3, long, 0.2, 0.44, "curb", 0.02)
    box(mid, -4.1, -0.3, long, 0.2, 0.44, "curb", 0.02)
    box(mid, -9.2, -0.3, long, 10, 0.42, "pave", 0)
    for i in range(int(start / 3.2), int(end / 3.2) + 1):
        box(i * 3.2, -0.55, -0.002, 1.5, 0.13, 0.008, "line", 0)
    # joints of the pavement
    x = math.floor(start)
    while x < end:
        box(x, 3.05, 0.119, 0.02, 1.7, 0.004, "seam", 0)
        x += 0.9
    box(mid, 3.05, 0.119, long, 0.02, 0.004, "seam", 0)


def hedge(x0, x1, y=6.6, high=1.25, seed=90):
    """Closes the view between two houses."""
    rng = random.Random(seed)
    x = x0
    while x < x1:
        bush(x, y + rng.uniform(-0.15, 0.15), 1.7, high * rng.uniform(0.9, 1.1), seed + int(x * 10), 900, (0, 2, 2))
        x += 0.95


def fence(x0, x1, y=5.2):
    for i in range(int((x1 - x0) / 0.16)):
        box(x0 + i * 0.16, y, 0.12, 0.09, 0.03, 0.78 + 0.05 * (i % 2), "frame", 0.01)
    for z in (0.3, 0.68):
        box((x0 + x1) / 2, y + 0.04, z, x1 - x0, 0.03, 0.06, "frame", 0.005)


def bench(x, y=3.3):
    for k in range(3):
        box(x, y - 0.18 + k * 0.17, 0.55, 1.7, 0.13, 0.05, "wood", 0.01)
    for k in range(2):
        box(x, y + 0.26, 0.76 + k * 0.2, 1.7, 0.04, 0.14, "wood", 0.01)
    for s in (-1, 1):
        box(x + s * 0.7, y, 0.12, 0.06, 0.5, 0.44, "iron", 0.01)
        box(x + s * 0.7, y + 0.29, 0.5, 0.06, 0.05, 0.6, "iron", 0.01)


def warehouse(x):
    w, y = 15.0, 5.4
    box(x, y + 2, 0, w, 4, 5.9, "hall", 0.03)
    for i in range(int(w / 0.3)):
        box(x - w / 2 + 0.15 + i * 0.3, y - 0.02, 1.0, 0.13, 0.05, 4.7, "rib", 0.015)
    box(x, y - 0.06, 5.72, w + 0.1, 0.2, 0.32, "green", 0.02)
    box(x, y - 0.05, 0.0, w, 0.14, 1.0, "stone", 0.02)
    for i, place in enumerate((-5.0, -1.4, 2.2)):
        cx = x + place
        box(cx, y - 0.12, 0.95, 2.5, 0.2, 2.75, "iron", 0.02)
        if i == 1:
            box(cx, y - 0.16, 1.0, 2.2, 0.16, 2.5, "inside", 0)
            box(cx, y - 0.22, 3.0, 2.2, 0.06, 0.5, "green", 0.01)
            for px, pz, s, turn in ((-0.62, 1.0, 1.35, 4), (0.12, 1.0, 1.2, -5), (0.72, 1.0, 1.0, 3), (-0.5, 1.5, 1.1, -3), (0.2, 1.44, 0.9, 6)):
                parcel(cx + px, y - 0.45, pz, 0.52 * s, 0.42 * s, 0.37 * s, turn)
        else:
            for k in range(6):
                box(cx, y - 0.22, 1.0 + k * 0.42, 2.2, 0.06, 0.4, "green", 0.014)
        for s in (-1, 1):
            box(cx + s * 0.8, y - 0.35, 0.55, 0.22, 0.26, 0.42, "iron", 0.03)
        box(cx, y - 1.0, 0, 2.6, 1.7, 0.98 if i == 1 else 0.12, "stone", 0.02)
        box(cx, y - 0.3, 4.0, 0.5, 0.35, 0.1, "iron", 0.02)
        box(cx, y - 0.3, 3.975, 0.4, 0.26, 0.03, "lamp", 0)
        if EVENING:
            glow(cx, y - 0.75, 3.7, 130)
    for i in range(5):
        window(x + 4.6 + (i % 5) * 0.62, y - 0.02, 4.2, 0.5, 0.7, i in (1, 2, 4), False, False)
    door(x + 5.6, y - 0.05, 0.12, 0.95, 2.1, "green")
    # a pallet with parcels on the pavement
    for k in range(3):
        box(x + 4.0, 3.5 + (k - 1) * 0.35, 0.12, 1.25, 0.12, 0.12, "wood", 0.01)
    box(x + 4.0, 3.5, 0.24, 1.25, 0.85, 0.035, "wood", 0.01)
    for px, py, pz, w_, d_, h_, turn in ((-0.32, 0, 0.275, 0.56, 0.7, 0.42, 1), (0.3, 0, 0.275, 0.56, 0.66, 0.5, -2), (-0.28, 0, 0.695, 0.5, 0.56, 0.34, 5), (0.3, 0, 0.775, 0.42, 0.42, 0.3, -8)):
        parcel(x + 4.0 + px, 3.5 + py, pz, w_, d_, h_, turn)
    street_lamp(x - 6.9)


def country(x0, x1):
    mid, long = (x0 + x1) / 2, x1 - x0
    box(mid, 9.2, -0.3, long, 13.6, 0.46, "grass", 0.03)
    # a low hill behind the road
    for cx, r, h in ((x0 + 5, 7.5, 1.0), (mid + 3, 9, 1.5), (x1 - 5, 7, 0.9)):
        ball(cx, 13, -0.2, r, "grass", h / r * 1.6)
    for i in range(int(long / 2)):
        box(x0 + 1 + i * 2, 2.75, 0.1, 0.09, 0.12, 0.72, "steel", 0.01)
    box(mid, 2.66, 0.55, long - 0.6, 0.06, 0.28, "steel", 0.05)
    for x, y, h, w, seed in ((x0 + 2.2, 6.4, 4.9, 3.1, 1), (x0 + 4.9, 8.6, 5.7, 3.4, 2), (mid + 3.4, 7.4, 5.4, 3.5, 3), (x1 - 3.2, 6.2, 4.3, 2.8, 4), (x1 - 0.9, 8.8, 5.6, 3.2, 5)):
        tree(x, y, h, w, seed)
    for i, (x, w, h) in enumerate(((x0 + 3.4, 1.5, 0.9), (mid - 2.2, 1.7, 0.8), (mid + 5.4, 1.4, 0.9), (x1 - 4.7, 1.3, 0.8))):
        bush(x, 4.8, w, h, 20 + i, 800)
    # a road sign without words, the way it stands beside a motorway
    for s in (-1, 1):
        rod(mid - 1.0 + s * 0.8, 3.4, 1.7, 0.05, 3.4, "steel")
    box(mid - 1.0, 3.3, 2.15, 2.7, 0.06, 1.5, "frame", 0.05)
    box(mid - 1.0, 3.265, 2.2, 2.6, 0.03, 1.4, "sign", 0.05)
    prism([(mid - 1.75, 2.5), (mid - 1.61, 2.5), (mid - 1.61, 3.05), (mid - 1.45, 3.05), (mid - 1.68, 3.33), (mid - 1.91, 3.05), (mid - 1.75, 3.05)], 3.235, 0.02, "frame", 0)
    for k, w in enumerate((1.25, 0.9)):
        box(mid - 1.25 + w / 2, 3.24, 3.0 - k * 0.38, w, 0.02, 0.14, "frame", 0.02)


def town(x):
    """Four houses of an old street."""
    gable(x - 5.6, FACE + 0.3, 4.0, 6, 3.9, 2.3, "blue", "roof")
    door(x - 6.6, FACE + 0.3, 0.12, 0.95, 2.05, "slate")
    window(x - 4.9, FACE + 0.3, 1.0, 1.0, 1.2)
    for i, dx in enumerate((-1.1, 0, 1.1)):
        window(x - 5.6 + dx, FACE + 0.3, 2.95, 0.62, 1.05, i != 1)
    window(x - 5.6, FACE + 0.3, 4.75, 0.6, 0.75)

    eaves(x - 1.5, FACE + 0.3, 4.1, 5, 4.2, 1.9, "sand", "slate")
    door(x - 1.5, FACE + 0.3, 0.12, 1.0, 2.1, "leafgreen")
    for dx in (-1.35, 1.35):
        window(x - 1.5 + dx, FACE + 0.3, 1.0, 0.85, 1.2, dx > 0)
    for i, dx in enumerate((-1.35, 0, 1.35)):
        window(x - 1.5 + dx, FACE + 0.3, 2.85, 0.75, 1.0, i != 2)
    chimney(x - 2.6, FACE + 3.2, 5.3)

    gable(x + 2.5, FACE + 0.3, 3.7, 6, 4.4, 2.0, "rose", "slate")
    box(x + 2.5, FACE + 0.2, 0.12, 2.9, 0.12, 2.15, "frame", 0.02)
    box(x + 1.95, FACE + 0.12, 0.6, 1.6, 0.05, 1.5, "glass", 0)
    box(x + 3.35, FACE + 0.12, 0.14, 0.8, 0.05, 1.96, "glass", 0)
    for i in range(7):
        o = box(x + 1.27 + i * 0.41, FACE - 0.22, 2.42, 0.41, 0.95, 0.05, "frame" if i % 2 else "leafgreen", 0.01)
        o.rotation_euler[0] = 0.36
    for dx in (-0.85, 0.85):
        window(x + 2.5 + dx, FACE + 0.3, 3.2, 0.75, 1.05, dx < 0)
    window(x + 2.5, FACE + 0.3, 4.95, 0.55, 0.65, False)
    for k, (dx, s) in enumerate(((-0.5, 41), (0.35, 42))):
        planter(x + 1.75 + dx, FACE - 0.45, s, 0.7)

    tree(x + 6.1, 3.35, 5.0, 2.7, 6)
    box(x + 6.1, 3.35, 0.115, 1.0, 1.0, 0.03, "bark", 0.01)
    street_lamp(x - 3.65)


def home(x):
    """The green front door of the landing page, seen from across the street."""
    eaves(x - 0.4, FACE + 0.5, 8.2, 5.4, 4.5, 2.1, "white", "roof")
    chimney(x + 2.4, FACE + 3.4, 5.8)
    y = FACE + 0.5
    box(x, y - 0.55, 0.0, 2.1, 1.2, 0.27, "stone", 0.02)
    box(x, y - 1.25, 0.0, 2.1, 0.5, 0.19, "stone", 0.02)
    door(x, y, 0.27, 1.1, 2.3, "green", False)
    box(x, y - 0.45, 0.27, 0.95, 0.5, 0.02, "wood", 0.006)
    box(x + 0.95, y - 0.09, 1.95, 0.13, 0.14, 0.24, "lamp", 0.03)
    box(x + 0.95, y - 0.09, 2.19, 0.17, 0.18, 0.03, "brass", 0.008)
    if EVENING:
        glow(x + 0.95, y - 0.4, 2.0, 60, 0.08)
    prism([(x - 0.95, 2.72), (x + 0.95, 2.72), (x + 0.95, 2.8), (x - 0.95, 2.8)], y - 0.35, 0.8, "slate", 0.02)
    box(x - 1.05, y - 0.08, 1.3, 0.36, 0.14, 0.28, "brass", 0.02)
    for i, dx in enumerate((-3.1, 2.35)):
        window(x + dx, y, 1.15, 1.25 if i == 0 else 1.05, 1.3)
    for i, dx in enumerate((-3.1, -1.4, 0.35, 2.35)):
        window(x + dx, y, 3.0, 0.85, 1.05, i in (0, 2))
    planter(x - 1.55, y - 0.65, 51, 1.05)
    planter(x + 1.5, y - 0.65, 52, 0.85)
    for i, dx in enumerate((-4.0, -3.0, 3.1)):
        bush(x + dx, y - 0.55, 1.25, 0.85, 60 + i, 750)
    tree(x - 6.0, 4.3, 5.6, 3.1, 7)


def parcel_shop(x):
    """A corner shop that takes parcels, with a locker beside it."""
    box(x, FACE + 2.0, 0, 7.6, 3.4, 4.6, "sand", 0.03)
    box(x, FACE + 0.2, 4.55, 7.8, 0.4, 0.22, "frame", 0.03)
    y = FACE + 0.3
    box(x - 0.6, y - 0.05, 0.12, 5.6, 0.16, 2.7, "frame", 0.02)
    box(x - 2.0, y - 0.12, 0.62, 2.4, 0.06, 1.95, "inside", 0)
    box(x + 0.95, y - 0.12, 0.62, 1.9, 0.06, 1.95, "inside", 0)
    box(x - 0.45, y - 0.13, 0.14, 0.78, 0.05, 2.35, "glass", 0.01)
    for sx, row in ((-2.0, 2.2), (0.95, 1.7)):
        for level in (0.66, 1.42):
            box(x + sx, y - 0.2, level - 0.04, row, 0.2, 0.04, "wood", 0.005)
    rng = random.Random(8)
    for sx, count in ((-2.95, 4), (0.3, 3)):
        for level in (0.66, 1.42):
            for i in range(count):
                parcel(x + sx + i * 0.62, y - 0.28, level, rng.uniform(0.36, 0.52), 0.24, rng.uniform(0.28, 0.56), rng.uniform(-4, 4))
    for i in range(13):
        o = box(x - 3.18 + i * 0.43, y - 0.55, 2.78, 0.43, 1.15, 0.05, "frame" if i % 2 else "leafgreen", 0.01)
        o.rotation_euler[0] = 0.36
    for i, dx in enumerate((-2.6, -0.6, 1.4)):
        window(x + dx, y, 3.35, 0.95, 0.85, i != 1)
    # the locker
    box(x + 5.4, y - 0.1, 0.12, 2.7, 0.75, 2.25, "green", 0.03)
    box(x + 5.4, y - 0.45, 2.37, 3.0, 1.5, 0.08, "slate", 0.02)
    for c in range(5):
        heights = ((0.5, 0.5, 0.5, 0.42), (0.9, 0.5, 0.52), (0.62, 0.78, 0.52), (0.5, 0.5, 0.92), (0.42, 0.5, 0.5, 0.5))[c]
        z = 0.22
        for h in heights:
            box(x + 4.36 + c * 0.52, y - 0.49, z, 0.49, 0.05, h - 0.03, "hall", 0.012)
            box(x + 4.54 + c * 0.52, y - 0.525, z + h * 0.45, 0.04, 0.03, 0.09, "seam", 0.004)
            z += h
    if EVENING:
        glow(x + 5.4, y - 0.9, 2.2, 45)
        glow(x - 0.6, y - 0.9, 2.3, 55)


def bank(x):
    y = FACE + 0.7
    box(x, y + 1.8, 0, 8.0, 3.2, 4.9, "stone", 0.03)
    for k in range(3):
        box(x, y - 0.75 + k * 0.32, 0.0, 6.6 - k * 0.3, 1.6 - k * 0.3, 0.14 * (k + 1), "stone", 0.015)
    box(x, y + 0.1, 0.3, 5.6, 0.1, 3.5, "inside", 0)
    box(x, y + 0.02, 0.42, 1.5, 0.06, 2.75, "green", 0.02)
    for s in (-1, 1):
        box(x + s * 0.36, y - 0.03, 0.5, 0.6, 0.04, 2.5, "green", 0.02)
        box(x + s * 0.36, y - 0.06, 1.6, 0.44, 0.02, 1.25, "glass", 0)
        window(x + s * 1.85, y + 0.06, 1.3, 0.8, 1.9)
    for i in range(4):
        cx = x - 2.55 + i * 1.7
        rod(cx, y - 0.42, 2.1, 0.235, 3.3, "stone", bevel=0.01)
        box(cx, y - 0.42, 0.42, 0.62, 0.62, 0.14, "stone", 0.02)
        box(cx, y - 0.42, 3.72, 0.66, 0.66, 0.16, "stone", 0.03)
    box(x, y - 0.35, 3.88, 6.5, 1.1, 0.5, "stone", 0.02)
    prism([(x - 3.45, 4.38), (x + 3.45, 4.38), (x, 5.75)], y - 0.35, 1.25, "stone", 0.03)
    prism([(x - 2.5, 4.56), (x + 2.5, 4.56), (x, 5.5)], y - 0.99, 0.06, "white", 0.02)
    rod(x, y - 1.03, 4.92, 0.27, 0.06, "brass", "y", bevel=0.02)
    if EVENING:
        for s in (-1, 1):
            glow(x + s * 1.7, y - 0.2, 3.3, 55)
    tree(x - 6.6, 4.4, 5.3, 2.9, 9)
    planter(x - 3.75, y - 1.0, 71, 1.0)
    planter(x + 3.75, y - 1.0, 72, 1.0)
    street_lamp(x - 4.7)


def workshop(x):
    y = FACE + 0.4
    gable(x, y, 7.4, 6, 3.7, 1.9, "white", "slate")
    box(x - 0.9, y - 0.03, 0.05, 4.3, 0.14, 3.05, "iron", 0.02)
    box(x - 0.9, y - 0.09, 0.12, 4.0, 0.08, 2.82, "inside", 0)
    for k in range(2):
        box(x - 0.9, y - 0.16, 2.66 + k * 0.2, 4.0, 0.05, 0.18, "leafgreen", 0.012)
    # a bench with tools on the wall
    box(x - 1.2, y - 0.35, 0.92, 2.7, 0.5, 0.08, "wood", 0.01)
    for dx in (-2.4, -0.05):
        box(x + dx, y - 0.35, 0.12, 0.1, 0.42, 0.8, "wood", 0.01)
    box(x - 1.2, y - 0.14, 1.4, 2.6, 0.04, 0.95, "wood", 0.01)
    for i, (h, m) in enumerate(((0.55, "steel"), (0.42, "tail"), (0.62, "steel"), (0.36, "brass"), (0.5, "steel"), (0.58, "sign"))):
        cx = x - 2.25 + i * 0.42
        box(cx, y - 0.19, 1.98 - h * 0.6, 0.06, 0.04, h * 0.7, m, 0.01)
        rod(cx, y - 0.19, 2.02 + h * 0.08, 0.075, 0.05, "steel", "y")
    parcel(x - 1.9, y - 0.38, 1.0, 0.55, 0.4, 0.34, 6)
    # a kettle on the bench waits for its repair
    rod(x - 0.75, y - 0.38, 1.15, 0.15, 0.3, "steel", bevel=0.04)
    ball(x - 0.75, y - 0.38, 1.31, 0.05, "iron")
    rod(x + 0.45, y - 0.5, 0.42, 0.2, 0.06, "wood", bevel=0.01)
    rod(x + 0.45, y - 0.5, 0.25, 0.03, 0.34, "iron")
    window(x + 2.45, y, 1.1, 1.1, 1.3)
    window(x, y, 3.75, 0.95, 0.85)
    if EVENING:
        glow(x - 0.9, y - 0.6, 2.4, 70)
    bush(x + 2.6, y - 0.55, 1.6, 0.8, 81, 750)
    tree(x - 5.9, 4.6, 5.2, 2.9, 10)
    street_lamp(x + 4.4)


def far():
    """Low hills and trees behind everything. They move slower than the street."""
    rng = random.Random(3)
    x = FROM - 10
    while x < TO + 10:
        r = rng.uniform(6, 11)
        ball(x, 40, -10.5, r, "far2", rng.uniform(0.32, 0.5))
        x += r * 0.8
    x = FROM - 5
    while x < TO + 5:
        r = rng.uniform(0.55, 1.05)
        ball(x, 30, -6.4 + r * 0.7, r, "far", rng.uniform(1.0, 1.5))
        x += rng.uniform(0.7, 2.6)
    for x in (18, 23.5, 27.5):
        rod(x, 34, -3.5, 0.06, 6.4, "frame")
        for k in range(3):
            blade = box(0, 0, 0, 0.13, 0.03, 1.9, "frame", 0.02)
            a = k * math.tau / 3 + x
            blade.rotation_euler[1] = a
            blade.location = (x + math.sin(a) * 0.95, 33.9, -0.3 + math.cos(a) * 0.95)


def van(parts):
    """A white delivery van with a green band. `parts` says what the picture shows."""
    y, w = LANE, 2.0
    front = y - w / 2
    if parts == "body" or parts == "shadow":
        outline = [(-2.72, 0.5), (-2.76, 1.2), (-2.7, 2.42), (-2.5, 2.6), (0.75, 2.62), (1.12, 2.5), (1.92, 1.62), (2.55, 1.36), (2.76, 1.12), (2.8, 0.62), (2.74, 0.5)]
        shell = prism(outline, y, w, "paint", 0.11)
        shell.modifiers["bevel"].segments = 6
        cuts = []
        for cx in (-1.72, 1.78):
            cuts.append(rod(cx, front, 0.42, 0.52, 0.9, "trim", "y", sides=96))
        cuts.append(box(-0.12, front + 0.35, 0.62, 1.22, 1.2, 1.72, "trim", 0))
        for cut in cuts:
            mod = shell.modifiers.new("cut", "BOOLEAN")
            mod.object, mod.solver = cut, "EXACT"
            cut.hide_render = True
        # Bevel first, then the cuts, so their edges stay crisp.
        # inside
        box(-0.12, front + 0.98, 0.6, 1.5, 0.05, 1.8, "cargo", 0)
        box(-0.12, front + 0.5, 0.58, 1.26, 1.0, 0.05, "trim", 0)
        for z in (1.2, 1.78):
            box(-0.12, front + 0.62, z, 1.24, 0.6, 0.035, "seam", 0)
        rng = random.Random(4)
        for z, widths in ((0.63, (0.52, 0.42)), (1.235, (0.36, 0.44, 0.24)), (1.815, (0.5, 0.36))):
            px = -0.68
            for pw in widths:
                parcel(px + pw / 2, front + 0.52, z, pw, 0.4, rng.uniform(0.3, 0.46), rng.uniform(-3, 3))
                px += pw + 0.04
        for cx in (-1.72, 1.78):
            rod(cx, front + 0.35, 0.42, 0.5, 0.5, "trim", "y")
        # trim
        box(0.03, front + 0.02, 0.42, 2.3, 0.12, 0.16, "trim", 0.03)
        for cx in (-1.72, 1.78):
            arch = rod(cx, front + 0.03, 0.42, 0.565, 0.09, "trim", "y", bevel=0.015, sides=96)
            hole = rod(cx, front, 0.42, 0.5, 0.6, "trim", "y", sides=96)
            low = box(cx, front, -0.5, 2, 0.6, 0.86, "trim", 0)
            for cut in (hole, low):
                mod = arch.modifiers.new("cut", "BOOLEAN")
                mod.object, mod.solver = cut, "EXACT"
                cut.hide_render = True
        box(2.66, y, 0.42, 0.34, w - 0.04, 0.42, "trim", 0.08)
        box(-2.7, y, 0.42, 0.2, w - 0.04, 0.3, "trim", 0.05)
        # cab window, door and mirror
        prism([(0.62, 1.55), (1.86, 1.55), (1.8, 1.66), (1.16, 2.33), (0.62, 2.33)], front, 0.03, "window", 0.012)
        prism([(1.2, 1.55), (1.225, 1.55), (1.225, 2.28), (1.2, 2.28)], front - 0.018, 0.012, "trim", 0)
        for x0, z0, z1 in ((0.545, 0.6, 2.42), (1.36, 0.98, 1.52), (-0.78, 0.6, 2.42)):
            box(x0, front - 0.001, z0, 0.014, 0.012, z1 - z0, "seam", 0)
        box(0.95, front - 0.02, 1.34, 0.22, 0.05, 0.05, "trim", 0.015)
        rod(1.62, front - 0.16, 1.62, 0.02, 0.26, "trim", "y")
        box(1.6, front - 0.3, 1.56, 0.17, 0.16, 0.36, "trim", 0.04)
        # windscreen, lights
        prism([(1.16, 2.475), (1.2, 2.49), (1.975, 1.64), (1.93, 1.62)], y, w - 0.3, "window", 0.01)
        prism([(2.32, 1.3), (2.62, 1.2), (2.74, 1.02), (2.36, 1.06)], front + 0.06, 0.16, "light", 0.02)
        box(-2.72, front + 0.05, 1.05, 0.09, 0.14, 0.62, "tail", 0.02)
        # the band
        box(-1.77, front - 0.002, 1.02, 1.9, 0.012, 0.2, "tape", 0)
        box(0.95 + 0.42, front - 0.002, 1.02, 1.6, 0.012, 0.2, "tape", 0)
        box(-1.0, y, 2.6, 2.6, 1.5, 0.05, "paint", 0.02)
    if parts == "door":
        box(-0.12, front - 0.03, 0.6, 1.26, 0.06, 1.78, "paint", 0.03)
        box(-0.12, front - 0.063, 1.02, 1.25, 0.012, 0.2, "tape", 0)
        box(0.36, front - 0.08, 1.32, 0.06, 0.05, 0.24, "trim", 0.015)
    if parts in ("wheel", "shadow"):
        for cx in (0.0,) if parts == "wheel" else (-1.72, 1.78):
            wheel(cx, front + 0.12)


def wheel(cx, y):
    z = 0.42
    rod(cx, y, z, 0.42, 0.24, "tyre", "y", bevel=0.05, sides=128)
    rod(cx, y - 0.03, z, 0.29, 0.22, "trim", "y", bevel=0.01, sides=96)
    ring = rod(cx, y - 0.05, z, 0.3, 0.21, "rim", "y", bevel=0.012, sides=96)
    hole = rod(cx, y - 0.1, z, 0.255, 0.4, "rim", "y", sides=96)
    mod = ring.modifiers.new("cut", "BOOLEAN")
    mod.object, mod.solver = hole, "EXACT"
    hole.hide_render = True
    for k in range(5):
        a = k * math.tau / 5
        spoke = box(0, 0, -0.14, 0.085, 0.08, 0.28, "rim", 0.02)
        spoke.rotation_euler[1] = a
        spoke.location = (cx + math.sin(a) * 0.14, y - 0.12, z + math.cos(a) * 0.14)
    rod(cx, y - 0.1, z, 0.075, 0.16, "rim", "y", bevel=0.02)


# light
sun = bpy.data.lights.new("sun", "SUN")
sun.energy, sun.angle, sun.color = (0.16, 0.05, (0.55, 0.68, 1)) if EVENING else (4.0, math.radians(2.4), (1, 0.9, 0.78))
lamp = bpy.data.objects.new("sun", sun)
objects.link(lamp)
lamp.rotation_mode = "QUATERNION"
lamp.rotation_quaternion = Vector((0.55, 0.62, -0.8)).to_track_quat("-Z", "Y")
world = bpy.data.worlds.new("world")
scene.world = world
world.use_nodes = True
sky = world.node_tree.nodes["Background"]
sky.inputs[0].default_value = (0.13, 0.24, 0.55, 1) if EVENING else (0.72, 0.83, 1, 1)
sky.inputs[1].default_value = 0.5 if EVENING else 1.05

# camera
width, height = TO - FROM, HIGH - LOW
left, low = FROM, LOW
if LAYER == "street":
    ground()
    warehouse(8)
    country(16.5, 36)
    town(44)
    home(58)
    parcel_shop(72)
    bank(86)
    workshop(100)
    hedge(48.6, 53.6, seed=91)
    fence(62.0, 67.6)
    hedge(62.4, 67.8, seed=92)
    bench(65.2)
    hedge(76.2, 81.8, 7.2, 1.5, seed=93)
    hedge(90.2, 96.0, seed=94)
    fence(90.4, 96.0)
    hedge(104.0, 112.0, seed=95)
    hedge(-8.0, 0.2, seed=96)
elif LAYER == "far":
    far()
elif LAYER == "parcel":
    left, low, width, height = -0.5, -0.15, 1.0, 0.75
    parcel(0, 0, 0, 0.62, 0.44, 0.4, -14)
else:
    van(LAYER)
    # The picture of the van: 7 m wide, 3.6 m high, its middle at x = 0. A wheel has a picture of its own.
    base = LANE * math.sin(PITCH)
    left, low, width, height = -3.5, base - 0.55, 8.5, 3.6
    if LAYER == "wheel":
        middle = 0.42 * math.cos(PITCH) + (LANE - 1.0) * math.sin(PITCH)
        left, low, width, height = -0.45, middle - 0.45, 0.9, 0.9
    if LAYER == "shadow":
        for o in scene.objects:
            o.visible_camera = False
        bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
        plane = bpy.context.object
        plane.is_shadow_catcher = True

camera = bpy.data.cameras.new("camera")
eye = bpy.data.objects.new("camera", camera)
objects.link(eye)
scene.camera = eye
camera.type, camera.clip_end = "ORTHO", 200
camera.sensor_fit = "HORIZONTAL" if width >= height else "VERTICAL"
camera.ortho_scale = max(width, height)
eye.rotation_euler = (math.radians(90) - PITCH, 0, 0)
up = Vector((0, math.sin(PITCH), math.cos(PITCH)))
back = Vector((0, -math.cos(PITCH), math.sin(PITCH)))
eye.location = Vector((left + width / 2, 0, 0)) + up * (low + height / 2) + back * 60

r = scene.render
r.engine = "CYCLES"
c = scene.cycles
c.samples, c.use_denoising, c.denoiser = SAMPLES, True, "OPENIMAGEDENOISE"
c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces = 5, 3, 2, 2
c.use_adaptive_sampling, c.adaptive_threshold, c.sample_clamp_indirect = True, 0.04, 4
r.film_transparent = True
r.resolution_x, r.resolution_y = round(width * SCALE), round(height * SCALE)
r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGBA"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = 0.6 if EVENING else 0.42
started = time.time()
r.filepath = OUT
bpy.ops.render.render(write_still=True)
print(LAYER, r.resolution_x, r.resolution_y, round(time.time() - started, 1), "s", flush=True)
