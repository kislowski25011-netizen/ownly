"""The doorstep of the landing page, built and rendered with Blender's Python module.

How to run it and what comes out: docs/design/film.md
"""

import math
import os
import random
import sys
import time

import bpy
from mathutils import Quaternion, Vector

a = sys.argv
mode = a[1]
frames = eval(a[2])
W, H = map(int, a[3].split("x"))
S = int(a[4])
out = a[5]
still = a[6] if len(a) > 6 else ""
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
C = bpy.context.collection


def hexc(h, al=1):
    def f(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return tuple(f(int(h[i : i + 2], 16) / 255) for i in (1, 3, 5)) + (al,)


def mat(name, col, rough=0.6, bump=0, scale=40, var=0, metal=0, detail=6, trans=0, coat=0):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except:
        pass
    n = m.node_tree.nodes
    l = m.node_tree.links
    b = n.get("Principled BSDF")
    b.inputs["Base Color"].default_value = hexc(col)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if coat:
        b.inputs["Coat Weight"].default_value = coat
    if trans:
        b.inputs["Transmission Weight"].default_value = 0
        t = n.new("ShaderNodeBsdfTranslucent")
        t.inputs[0].default_value = hexc(col)
        mx = n.new("ShaderNodeMixShader")
        mx.inputs[0].default_value = trans
        o = n["Material Output"]
        l.new(b.outputs[0], mx.inputs[1])
        l.new(t.outputs[0], mx.inputs[2])
        l.new(mx.outputs[0], o.inputs[0])
    if bump or var:
        tc = n.new("ShaderNodeTexCoord")
        no = n.new("ShaderNodeTexNoise")
        no.inputs["Scale"].default_value = scale
        no.inputs["Detail"].default_value = detail
        l.new(tc.outputs["Object"], no.inputs["Vector"])
        if bump:
            bu = n.new("ShaderNodeBump")
            bu.inputs["Strength"].default_value = bump
            bu.inputs["Distance"].default_value = 0.01
            l.new(no.outputs[0], bu.inputs["Height"])
            l.new(bu.outputs[0], b.inputs["Normal"])
        if var:
            n2 = n.new("ShaderNodeTexNoise")
            n2.inputs["Scale"].default_value = scale * 0.08
            n2.inputs["Detail"].default_value = 8
            l.new(tc.outputs["Object"], n2.inputs["Vector"])
            r = n.new("ShaderNodeValToRGB")
            c = hexc(col)
            r.color_ramp.elements[0].position = 0.3
            r.color_ramp.elements[1].position = 0.7
            r.color_ramp.elements[0].color = tuple(x * (1 - var) for x in c[:3]) + (1,)
            r.color_ramp.elements[1].color = c
            l.new(n2.outputs[0], r.inputs[0])
            l.new(r.outputs[0], b.inputs["Base Color"])
    return m


M = dict(
    wall=mat("wall", "#f4f2ee", 0.9, 0.5, 28, 0.07),
    stone=mat("stone", "#cfcac1", 0.8, 0.35, 60, 0.18),
    pave=mat("pave", "#bdb8af", 0.85, 0.4, 45, 0.2),
    door=mat("door", "#08543d", 0.32, 0.04, 60, 0, coat=0.4),
    frame=mat("frame", "#e9e6df", 0.7, 0.2, 50, 0.05),
    brass=mat("brass", "#c79a4b", 0.28, metal=1),
    kraft=mat("kraft", "#c59a68", 0.82, 0.12, 160, 0.12),
    kraftin=mat("kraftin", "#cda676", 0.85, 0.12, 160, 0.08),
    tape=mat("tape", "#0a7350", 0.3),
    mat=mat("mat", "#7d6340", 1, 1, 190, 0.3),
    pot=mat("pot", "#d8d3c8", 0.75, 0.25, 40, 0.1),
    soil=mat("soil", "#3a2c20", 1, 1, 60),
    bark=mat("bark", "#6d5a48", 0.9, 0.5, 80),
    leaf=mat("leaf", "#5d7a4e", 0.5, trans=0.3),
    leaf2=mat("leaf2", "#8ba377", 0.55, trans=0.3),
    paper=mat("paper", "#ffffff", 0.85, trans=0.35),
    dark=mat("dark", "#1a1f22", 0.5),
)


def cube(name, loc, size, m, bev=0.004, parent=None, seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bev:
        b = o.modifiers.new("b", "BEVEL")
        b.width = bev
        b.segments = seg
    o.data.materials.append(M[m])
    for p in o.data.polygons:
        p.use_smooth = bool(bev)
    if bev:
        o.modifiers.new("w", "WEIGHTED_NORMAL")
    if parent:
        o.parent = parent
    return o


DX = 1.12
Z = 0.17
# wall with an opening for the door
cube("wl", (-4.25 + DX - 0.6, 0.25, 4), (8.5, 0.5, 8), "wall", 0)
cube("wr", (DX + 0.6 + 3, 0.25, 4), (6, 0.5, 8), "wall", 0)
cube("wt", (DX, 0.25, Z + 2.32 + 3), (1.2, 0.5, 6), "wall", 0)
cube("plinth", (-4.35 + DX - 0.75, -0.02, 0.14), (8.5, 0.05, 0.28), "stone", 0.01)
cube("plinth2", (DX + 0.8 + 3, -0.02, 0.14), (6, 0.05, 0.28), "stone", 0.01)
# frame, door
for s in (-1, 1):
    cube("fr", (DX + s * 0.56, 0.06, Z + 1.16), (0.1, 0.2, 2.32), "frame", 0.008)
cube("frt", (DX, 0.06, Z + 2.27), (1.02, 0.2, 0.1), "frame", 0.008)
cube("door", (DX, 0.13, Z + 1.11), (1.02, 0.06, 2.22), "door", 0.004)


def panel(x, z, w, h):
    cube("p1", (x, 0.098, z), (w, 0.02, h), "door", 0.009)
    cube("p2", (x, 0.088, z), (w - 0.07, 0.02, h - 0.07), "door", 0.009)


for s in (-1, 1):
    panel(DX + s * 0.235, Z + 1.62, 0.36, 0.9)
    panel(DX + s * 0.235, Z + 0.42, 0.36, 0.56)
cube("slot", (DX, 0.085, Z + 0.96), (0.3, 0.02, 0.075), "brass", 0.008)
cube("slot2", (DX, 0.074, Z + 0.96), (0.24, 0.012, 0.035), "brass", 0.005)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.034, location=(DX - 0.43, 0.045, Z + 1.02), segments=48, ring_count=24)
k = bpy.context.object
k.data.materials.append(M["brass"])
[setattr(p, "use_smooth", True) for p in k.data.polygons]
bpy.ops.mesh.primitive_cylinder_add(
    radius=0.04, depth=0.012, location=(DX - 0.43, 0.095, Z + 1.02), rotation=(math.pi / 2, 0, 0), vertices=48
)
bpy.context.object.data.materials.append(M["brass"])
bpy.ops.mesh.primitive_cylinder_add(
    radius=0.013, depth=0.06, location=(DX - 0.43, 0.07, Z + 1.02), rotation=(math.pi / 2, 0, 0)
)
bpy.context.object.data.materials.append(M["brass"])
# Closes the joints behind the step and under the slabs, otherwise the sky shines through them as blue lines.
cube("sill", (DX, 0.2, Z - 0.03), (1.2, 0.3, 0.064), "stone", 0)
cube("under", (0, -2.4, -0.1), (16, 5.4, 0.07), "pave", 0)
# step, pavement, mat
cube("step", (DX, -0.55, Z / 2), (2.3, 1.3, Z), "stone", 0.012)
random.seed(2)
for i in range(-9, 9):
    for j in range(0, 8):
        cube(
            "pv",
            (i * 0.62 + (0.31 if j % 2 else 0), -0.35 - j * 0.62, -0.03 + random.uniform(-0.002, 0.002)),
            (0.612, 0.612, 0.06),
            "pave",
            0.006,
            seg=2,
        )
cube("mat", (DX, -0.36, Z + 0.009), (0.92, 0.5, 0.018), "mat", 0.006)
# parcel
bw, bd, bh, t = 0.62, 0.44, 0.36, 0.006
root = bpy.data.objects.new("root", None)
C.objects.link(root)
root.location = (DX - 0.06, -0.62, Z + 0.002)
root.rotation_euler[2] = math.radians(-20)


def wall(loc, size):
    cube("b", loc, size, "kraft", 0.0015, root, 2)


wall((0, -bd / 2, bh / 2), (bw, t, bh))
wall((0, bd / 2, bh / 2), (bw, t, bh))
wall((-bw / 2, 0, bh / 2), (t, bd, bh))
wall((bw / 2, 0, bh / 2), (t, bd, bh))
wall((0, 0, t / 2), (bw, bd, t))
# The fold of the long flaps. Without it the sun draws a line across the paper.
for s in (-1, 1):
    cube("b", (0, s * bd / 2, bh + t / 2), (bw, t, t * 1.1), "kraft", 0.0015, root, 2)
fl = []


def flap(ax, sgn, w, l, lift, tape):
    h = bpy.data.objects.new("h", None)
    C.objects.link(h)
    h.parent = root
    if ax == "y":
        h.location = (0, sgn * bd / 2, bh + lift)
        cube("f", (0, -sgn * l / 2, 0), (w, l, t * 0.8), "kraft", 0.0015, h, 2)
    else:
        h.location = (sgn * bw / 2, 0, bh + lift)
        cube("f", (-sgn * l / 2, 0, 0), (l, w, t * 0.8), "kraft", 0.0015, h, 2)
    if tape:
        cube("tp", (0, -sgn * (l - 0.016), t * 0.45), (w * 0.998, 0.032, 0.0008), "tape", 0, h)
    fl.append((h, ax, sgn))


flap("x", -1, bd - 0.012, bd / 2 - 0.004, 0, 0)
flap("x", 1, bd - 0.012, bd / 2 - 0.004, 0, 0)
flap("y", 1, bw, bd / 2 - 0.0008, t, 1)
flap("y", -1, bw, bd / 2 - 0.0008, t, 1)
for s in (-1, 1):
    cube("te", (s * (bw / 2 + 0.0036), 0, bh - 0.045), (0.0008, 0.064, 0.1), "tape", 0, root)
# label
bpy.ops.mesh.primitive_plane_add(size=1, location=(0.13, -bd / 2 - 0.0042, 0.14), rotation=(math.pi / 2, 0, 0))
lb = bpy.context.object
lb.scale = (0.25, 0.17, 1)
lb.parent = root
m = bpy.data.materials.new("label")
try:
    m.use_nodes = True
except:
    pass
n = m.node_tree.nodes
im = n.new("ShaderNodeTexImage")
im.image = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "label.png"))
m.node_tree.links.new(im.outputs[0], n["Principled BSDF"].inputs["Base Color"])
n["Principled BSDF"].inputs["Roughness"].default_value = 0.5
lb.data.materials.append(m)
# tissue paper inside
bpy.ops.mesh.primitive_grid_add(x_subdivisions=200, y_subdivisions=150, size=1, location=(0, 0, 0.22))
g = bpy.context.object
g.scale = (bw * 0.965, bd * 0.955, 1)
g.parent = root
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
for nm, ty, sc_, st in (("a", "VORONOI", 0.16, 0.07), ("b", "CLOUDS", 0.14, 0.07), ("c", "VORONOI", 0.05, 0.016)):
    tx = bpy.data.textures.new(nm, ty)
    tx.noise_scale = sc_
    d = g.modifiers.new(nm, "DISPLACE")
    d.texture = tx
    d.strength = st
    d.texture_coords = "LOCAL"
    d.mid_level = 0.5
g.modifiers.new("s", "SMOOTH").iterations = 2
g.data.materials.append(M["paper"])
[setattr(p, "use_smooth", True) for p in g.data.polygons]


# plants
def leafmesh():
    me = bpy.data.meshes.new("leaf")
    L = [
        (0, 0, 0),
        (0.35, 0.2, 0.03),
        (0.7, 0.16, 0.02),
        (1, 0, -0.06),
        (0.7, -0.16, 0.02),
        (0.35, -0.2, 0.03),
        (0.35, 0, -0.02),
        (0.7, 0, -0.03),
    ]
    me.from_pydata(L, [], [(0, 6, 1), (1, 6, 7, 2), (2, 7, 3), (0, 5, 6), (5, 4, 7, 6), (4, 3, 7)])
    [setattr(p, "use_smooth", True) for p in me.polygons]
    return me


L1 = leafmesh()
L1.materials.append(M["leaf"])
L2 = leafmesh()
L2.materials.append(M["leaf2"])


def leaf(p, d, s, rng):
    o = bpy.data.objects.new("l", rng.choice([L1, L1, L2]))
    C.objects.link(o)
    o.location = p
    q = d.to_track_quat("X", "Z")
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = q @ Quaternion((1, 0, 0), rng.uniform(-1.4, 1.4))
    o.scale = (s, s * 0.8, s)


def tube(pts, r):
    cu = bpy.data.curves.new("c", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1)
        sp.points[i].radius = 1 - 0.7 * i / len(pts)
    o = bpy.data.objects.new("c", cu)
    cu.materials.append(M["bark"])
    C.objects.link(o)


def branch(p, d, length, r, rng, depth, ls):
    pts = [p.copy()]
    n = 9
    for i in range(n):
        d = (d + Vector((rng.uniform(-0.22, 0.22), rng.uniform(-0.22, 0.22), rng.uniform(-0.12, 0.16)))).normalized()
        p = p + d * length / n
        pts.append(p.copy())
        if depth == 0 or i > 4:
            for s in (-1, 1):
                ld = (
                    d * 0.7 + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.5, 0.8))) * 0.8
                ).normalized()
                leaf(p, ld, ls * rng.uniform(0.7, 1.15), rng)
        if depth and i >= 2:
            for _ in range(1 if i < 5 else 2):
                nd = (
                    d * 0.6 + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.1, 0.9))) * 0.75
                ).normalized()
                branch(p, nd, length * 0.5, r * 0.5, rng, depth - 1, ls)
    tube(pts, r)


rng = random.Random(11)
PX, PY = 2.02, -0.36
bpy.ops.mesh.primitive_cone_add(vertices=96, radius1=0.15, radius2=0.21, depth=0.4, location=(PX, PY, Z + 0.2))
p = bpy.context.object
p.data.materials.append(M["pot"])
[setattr(f, "use_smooth", len(f.vertices) < 5) for f in p.data.polygons]
b = p.modifiers.new("b", "BEVEL")
b.width = 0.012
b.segments = 4
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.185, depth=0.01, location=(PX, PY, Z + 0.404))
bpy.context.object.data.materials.append(M["soil"])
for i in range(3):
    branch(
        Vector((PX + rng.uniform(-0.03, 0.03), PY + rng.uniform(-0.03, 0.03), Z + 0.4)),
        Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), 1)),
        1.15,
        0.013,
        rng,
        2,
        0.075,
    )
# a tree outside the picture throws its shadow on the wall
sun_dir = Vector((0.62, 0.66, -0.62)).normalized()
rg = random.Random(5)
for x, z in ((-2.6, 2.9), (-1.5, 3.3), (-3.0, 1.9), (-0.6, 3.4)):
    at = Vector((x, 0, z)) - sun_dir * 3.4
    for i in range(2):
        branch(at, Vector((rg.uniform(0.2, 1), rg.uniform(-0.3, 0.3), rg.uniform(-0.8, 0.1))), 1.5, 0.012, rg, 2, 0.13)
# light
s = bpy.data.lights.new("sun", "SUN")
s.energy = 4.6
s.angle = math.radians(1.6)
s.color = (1, 0.86, 0.70)
so = bpy.data.objects.new("sun", s)
C.objects.link(so)
so.rotation_mode = "QUATERNION"
so.rotation_quaternion = sun_dir.to_track_quat("-Z", "Y")
w = bpy.data.worlds.new("w")
sc.world = w
try:
    w.use_nodes = True
except:
    pass
bg = w.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.62, 0.76, 1, 1)
bg.inputs[1].default_value = 0.95
# camera
cam = bpy.data.cameras.new("cam")
co = bpy.data.objects.new("cam", cam)
C.objects.link(co)
sc.camera = co
cam.clip_start = 0.01
cam.sensor_fit = "HORIZONTAL" if W >= H else "VERTICAL"
R = root.location
top = Vector((R.x, R.y, Z + bh))
if W >= H:
    K = [
        (0, (0.02, -4.7, 1.3), (0.02, 0, 1.12), 31),
        (0.34, (0.5, -2.75, 1.32), (0.92, -0.5, 0.62), 33),
        (0.62, (0.98, -1.6, 1.5), (R.x, R.y, 0.46), 34),
        (0.82, (R.x + 0.0, R.y - 0.42, 1.32), (R.x, R.y + 0.0, 0.42), 34),
        (1, (R.x, R.y - 0.02, 0.60), (R.x, R.y + 0.0, 0.3), 34),
    ]
else:
    K = [
        (0, (1.0, -6.4, 2.15), (1.0, 0, 2.15), 26),
        (0.34, (1.0, -3.7, 1.6), (1.02, -0.5, 0.95), 36),
        (0.62, (1.0, -2.5, 2.0), (R.x, R.y, 0.5), 36),
        (0.82, (R.x, R.y - 0.5, 1.85), (R.x, R.y, 0.42), 36),
        (1, (R.x, R.y - 0.02, 0.60), (R.x, R.y, 0.3), 36),
    ]


def cr(p0, p1, p2, p3, t0, t1, t2, t3, u):
    h = t2 - t1
    m1 = (p2 - p0) / (t2 - t0) * h if t2 != t0 else 0
    m2 = (p3 - p1) / (t3 - t1) * h if t3 != t1 else 0
    x = (u - t1) / h
    return (
        (2 * x**3 - 3 * x**2 + 1) * p1 + (x**3 - 2 * x**2 + x) * m1 + (-2 * x**3 + 3 * x**2) * p2 + (x**3 - x**2) * m2
    )


def at(u):
    i = 0
    while i < len(K) - 2 and u > K[i + 1][0]:
        i += 1
    k = [K[max(i - 1, 0)], K[i], K[i + 1], K[min(i + 2, len(K) - 1)]]
    f = lambda g: cr(*[g(q) for q in k], *[q[0] for q in k], u)
    return (
        Vector([f(lambda q, j=j: q[1][j]) for j in range(3)]),
        Vector([f(lambda q, j=j: q[2][j]) for j in range(3)]),
        f(lambda q: q[3]),
    )


def ss(a, b, x):
    return (lambda q: q * q * (3 - 2 * q))(min(1, max(0, (x - a) / (b - a))))


def pose(u):
    p, tg, ln = at(u)
    co.location = p
    co.rotation_mode = "QUATERNION"
    co.rotation_quaternion = (tg - p).to_track_quat("-Z", "Y")
    cam.lens = ln
    for i, (h, ax, sg) in enumerate(fl):
        # The short flaps wait until both long ones stand upright, otherwise they cut through them.
        e = ss(0.465, 0.68, u) if ax == "x" else ss(0.28 if sg > 0 else 0.3, 0.54 if sg > 0 else 0.56, u)
        A = math.radians(118 if ax == "x" else 128) * e
        h.rotation_euler = (0, sg * A, 0) if ax == "x" else (-sg * A, 0, 0)
    bg.inputs[1].default_value = 0.95 + 1.6 * ss(0.7, 1, u)


sc.render.engine = "CYCLES"
cy = sc.cycles
cy.samples = S
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"
cy.max_bounces = 5
cy.diffuse_bounces = 2
cy.glossy_bounces = 2
cy.transmission_bounces = 2
cy.transparent_max_bounces = 4
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.05
cy.sample_clamp_indirect = 4
sc.render.threads_mode = "AUTO"
sc.render.use_persistent_data = True
sc.render.resolution_x = W
sc.render.resolution_y = H
sc.render.image_settings.file_format = "PNG"
sc.view_settings.view_transform = "AgX"
sc.view_settings.exposure = 0.55
try:
    sc.view_settings.look = "AgX - Medium High Contrast"
except Exception as e:
    print(e)
if still:
    exec(open(still).read())
FN = float(os.environ.get("FN", "95"))
for f in frames:
    fn = f"{out}/{f:03d}.png"
    if os.path.exists(fn):
        continue
    t0 = time.time()
    if not still:
        pose(f / FN)
    sc.render.filepath = fn
    bpy.ops.render.render(write_still=True)
    print("F", f, round(time.time() - t0, 1), flush=True)
