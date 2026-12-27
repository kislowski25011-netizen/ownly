"""Our own models of twelve kinds of products, in white plaster. They stand for "no photo yet" in the list of orders.

python scene.py <kinds, comma separated or all> <size> <samples> <out folder> [turn]
Without "turn" one still per kind. With it the frames of the turn that ends in exactly that still.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, noise

KINDS, SIZE, SAMPLES, OUT = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
TURN = len(sys.argv) > 5
FRAMES = 16
os.makedirs(OUT, exist_ok=True)
D = bpy.data


def material(name, rgb, rough=0.62, coat=0.0):
    m = D.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Subsurface Weight"].default_value = 0.0
    return m


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    global WHITE, SHADE, INK
    WHITE = material("white", (0.86, 0.87, 0.89))
    SHADE = material("shade", (0.55, 0.60, 0.68))
    INK = material("ink", (0.02, 0.045, 0.12), 0.42, 0.15)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.exposure = 0.0
    w = D.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.90, 0.94, 1, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.46
    sc.world = w
    for loc, energy, size, color in [
        ((-3.4, -2.6, 5.2), 250, 2.2, (1, 0.975, 0.94)),
        ((4.5, -3.0, 2.2), 26, 4.0, (0.86, 0.92, 1)),
        ((1.5, 4.5, 4.0), 55, 3.0, (1, 1, 1)),
    ]:
        l = D.lights.new("l", "AREA")
        l.energy, l.size, l.color = energy, size, color
        o = D.objects.new("l", l)
        o.location = loc
        o.rotation_euler = (Vector((0, 0, 0.8)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(o)
    bpy.ops.mesh.primitive_plane_add(size=30)
    bpy.context.object.is_shadow_catcher = True
    cam = D.cameras.new("c")
    cam.lens = 100
    co = D.objects.new("c", cam)
    co.location = (0, -8.6, 3.35)
    co.rotation_euler = (Vector((0, 0, 0.80)) - co.location).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(co)
    sc.camera = co
    root = D.objects.new("root", None)
    sc.collection.objects.link(root)
    return root


def finish(o, mat, bevel=0.0, seg=5, sub=0, smooth=True):
    o.data.materials.clear()
    o.data.materials.append(mat)
    if bevel:
        m = o.modifiers.new("b", "BEVEL")
        m.width, m.segments, m.limit_method, m.angle_limit = bevel, seg, "ANGLE", 0.6
    if sub:
        m = o.modifiers.new("s", "SUBSURF")
        m.levels = m.render_levels = sub
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
        if bevel and not sub:
            o.modifiers.new("n", "WEIGHTED_NORMAL").keep_sharp = False
    o.parent = ROOT
    return o


def box(size, loc, mat, bevel=0.06, rot=(0, 0, 0), sub=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, mat, bevel, sub=sub)


def cyl(r, h, loc, mat, bevel=0.04, rot=(0, 0, 0), r2=None, v=96):
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r, radius2=r if r2 is None else r2, depth=h, location=loc, rotation=rot)
    return finish(bpy.context.object, mat, bevel)


def lathe(profile, mat, loc=(0, 0, 0), sub=2, steps=64):
    """Turns a line of (radius, height) once around the upright axis."""
    me = D.meshes.new("lathe")
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        rings.append([bm.verts.new((max(r, 1e-4) * math.cos(a), max(r, 1e-4) * math.sin(a), z))
                      for a in [2 * math.pi * i / steps for i in range(steps)]])
    for a, b in zip(rings, rings[1:]):
        for i in range(steps):
            bm.faces.new((a[i], a[(i + 1) % steps], b[(i + 1) % steps], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    o = D.objects.new("lathe", me)
    o.location = loc
    bpy.context.scene.collection.objects.link(o)
    return finish(o, mat, sub=sub)


def tube(points, r, mat, closed=False, res=24):
    cu = D.curves.new("t", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth, cu.bevel_resolution, cu.resolution_u, cu.use_fill_caps = r, 10, res, True
    s = cu.splines.new("BEZIER")
    s.bezier_points.add(len(points) - 1)
    for p, c in zip(s.bezier_points, points):
        p.co = c
        p.handle_left_type = p.handle_right_type = "AUTO"
    s.use_cyclic_u = closed
    o = D.objects.new("t", cu)
    bpy.context.scene.collection.objects.link(o)
    cu.materials.append(mat)
    o.parent = ROOT
    return o


def plump(outline, depth, mat, soft=0.16, loc=(0, 0, 0), smooth_steps=14, voxel=0.022, rot=(0, 0, 0)):
    """A flat outline (x, z) with body, soft like something filled."""
    me = D.meshes.new("p")
    bm = bmesh.new()
    front = [bm.verts.new((x, -depth / 2, z)) for x, z in outline]
    f = bm.faces.new(front)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, depth, 0), verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    o = D.objects.new("p", me)
    bpy.context.scene.collection.objects.link(o)
    finish(o, mat)
    r = o.modifiers.new("r", "REMESH")
    r.mode, r.voxel_size, r.use_smooth_shade = "VOXEL", voxel, True
    s = o.modifiers.new("s", "SMOOTH")
    s.factor, s.iterations = 0.5, int(smooth_steps * soft / 0.16)
    o.location, o.rotation_euler = loc, rot
    return o


def curve_outline(points, n=14):
    """A smooth closed line through the points (Catmull-Rom). A point with a third value stays a corner."""
    out = []
    k = len(points)
    for i in range(k):
        p0, p1, p2, p3 = (Vector(points[j % k][:2]) for j in (i - 1, i, i + 1, i + 2))
        if len(points[i % k]) > 2: p0 = p1
        if len(points[(i + 1) % k]) > 2: p3 = p2
        for s in range(n):
            t = s / n
            q = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t**3)
            out.append((q.x, q.y))
    return out


# ------------------------------------------------------------------ the twelve kinds and the parcel
def fashion():
    half = [(0.0, 1.62), (0.26, 1.70, 1), (0.42, 1.72, 1), (0.70, 1.60), (1.06, 1.16, 1), (0.80, 0.92, 1), (0.60, 1.10, 1), (0.60, 0.60), (0.62, 0.10, 1), (0.0, 0.07)]
    pts = half + [(-p[0], *p[1:]) for p in reversed(half[1:-1])]
    plump(curve_outline(pts), 0.40, WHITE, 0.20)
    neck = [(-0.29, 1.735, 1), (0.29, 1.735, 1), (0.20, 1.56), (0.0, 1.48), (-0.20, 1.56)]
    plump(curve_outline(neck), 0.415, INK, 0.05, voxel=0.014)


def shoes():
    side = [(-0.92, 0.16, 1), (-0.95, 0.60), (-0.86, 1.05), (-0.88, 1.52, 1), (-0.18, 1.58, 1), (-0.14, 1.08), (0.10, 0.80), (0.55, 0.66), (0.92, 0.48), (1.00, 0.16, 1)]
    plump(curve_outline(side), 0.62, WHITE, 0.24)
    sole = [(-0.98, 0.0, 1), (-0.99, 0.18, 1), (1.05, 0.18, 1), (1.05, 0.05), (0.9, 0.0, 1), (-0.28, 0.0, 1), (-0.33, 0.07, 1), (-0.42, 0.07, 1), (-0.47, 0.0, 1)]
    plump(curve_outline(sole), 0.70, INK, 0.07, voxel=0.016)
    for i, (x, z) in enumerate([(-0.10, 1.30), (-0.07, 1.10), (0.06, 0.93), (0.24, 0.81)]):
        a = math.radians([4, 18, 38, 58][i])
        tube([(x - 0.10 * math.cos(a), -0.25, z - 0.07), (x + 0.02, -0.12, z + 0.045), (x + 0.02, 0.12, z + 0.045), (x - 0.10 * math.cos(a), 0.25, z - 0.07)], 0.030, SHADE)
    return 14


def electronics():
    lean = D.objects.new("lean", None)
    bpy.context.scene.collection.objects.link(lean)
    parts = [
        lathe([(0, 0), (0.50, 0), (0.56, 0.05), (0.56, 0.34), (0.50, 0.42), (0.34, 0.62), (0.22, 0.98), (0.16, 1.06), (0, 1.07)], WHITE),
        lathe([(0, -0.012), (0.40, -0.012), (0.41, 0.0), (0, 0.0)], SHADE, sub=0),
    ]
    for x in (-0.21, 0.21):
        parts.append(cyl(0.062, 0.46, (x, 0, -0.23), INK, 0.03))
    for i in range(4):
        parts.append(lathe([(0.16, 0), (0.205 - i * 0.012, 0.015), (0.205 - i * 0.012, 0.05), (0.16, 0.065)], SHADE, (0, 0, 1.00 + i * 0.085), 1))
    parts.append(tube([(0, 0, 1.0), (0.0, 0, 1.38), (0.24, 0, 1.68), (0.66, 0, 1.50), (0.80, 0, 1.00), (0.62, 0, 0.55), (0.72, 0, 0.17), (1.18, 0.0, 0.22)], 0.055, WHITE))
    for p in parts:
        p.parent = lean
    lean.parent = ROOT
    lean.rotation_euler = (0, math.radians(-14), 0)
    lean.location = (-0.42, 0, 0.47)
    return 18


def home():
    lathe([(0, 0), (0.40, 0), (0.43, 0.03), (0.43, 0.08), (0.36, 0.12), (0.10, 0.17), (0.075, 0.30), (0.075, 1.0), (0.12, 1.12), (0, 1.12)], INK)
    lathe([(0.0, 1.70), (0.20, 1.69), (0.52, 1.56), (0.82, 1.27), (0.92, 1.02), (0.91, 0.98), (0.87, 0.98), (0.76, 1.20), (0.48, 1.47), (0.18, 1.60), (0.0, 1.61)], WHITE)
    return 0


def furniture():
    box((1.02, 0.98, 0.15), (0, 0, 0.80), WHITE, 0.065)
    for x in (-0.42, 0.42):
        for y in (-0.40, 0.40):
            cyl(0.035, 0.74, (x * 1.04, y * 1.04, 0.37), INK, 0.01, (math.copysign(0.07, y), -math.copysign(0.07, x), 0), 0.055)
        cyl(0.045, 0.62, (x * 0.9, 0.43, 1.14), INK, 0.02, (-0.10, 0, 0))
    box((1.02, 0.13, 0.50), (0, 0.47, 1.52), WHITE, 0.06, (-0.10, 0, 0))
    return 32


def kitchen():
    lathe([(0, 0), (0.70, 0), (0.79, 0.03), (0.81, 0.11), (0.81, 0.82), (0.83, 0.86), (0.83, 0.90), (0.78, 0.90), (0, 0.90)], WHITE)
    lathe([(0, 0.90), (0.80, 0.90), (0.83, 0.92), (0.82, 0.96), (0.55, 1.10), (0.20, 1.18), (0, 1.19)], SHADE)
    lathe([(0, 1.17), (0.08, 1.17), (0.07, 1.24), (0.17, 1.30), (0.17, 1.37), (0.10, 1.41), (0, 1.41)], INK)
    for s in (-1, 1):
        tube([(s * 0.79, -0.20, 0.66), (s * 1.02, -0.17, 0.67), (s * 1.08, 0, 0.67), (s * 1.02, 0.17, 0.67), (s * 0.79, 0.20, 0.66)], 0.050, INK)
    return 22


def beauty():
    lathe([(0, 0), (0.42, 0), (0.47, 0.04), (0.47, 0.98), (0.44, 1.08), (0.30, 1.17), (0.20, 1.20), (0.20, 1.26), (0, 1.26)], WHITE)
    lathe([(0, 1.25), (0.21, 1.25), (0.215, 1.27), (0.215, 1.42), (0.20, 1.44), (0, 1.44)], INK)
    cyl(0.055, 0.25, (0, 0, 1.52), INK, 0.01)
    lathe([(0, 1.60), (0.155, 1.60), (0.17, 1.62), (0.17, 1.72), (0.14, 1.755), (0, 1.76)], INK)
    tube([(0.05, 0, 1.69), (0.36, 0, 1.70), (0.52, 0, 1.66), (0.545, 0, 1.58)], 0.055, INK)
    o = box((0.62, 0.02, 0.42), (0, -0.47, 0.55), SHADE, 0.0)
    m = o.modifiers.new("sub", "SUBSURF"); m.subdivision_type = "SIMPLE"; m.levels = m.render_levels = 5
    # A label that follows the round bottle.
    d = o.modifiers.new("c", "SIMPLE_DEFORM"); d.deform_method, d.deform_axis, d.angle = "BEND", "Z", math.radians(74)
    o.location = (0, -0.473, 0.55)
    return -24


def groceries():
    p = [(0, 0.16), (0.12, 0.09), (0.30, 0.02), (0.50, 0.09), (0.73, 0.40), (0.80, 0.82), (0.74, 1.18), (0.52, 1.40), (0.28, 1.42), (0.10, 1.32), (0.0, 1.24)]
    o = lathe(p, WHITE)
    for v in o.data.vertices:  # five soft ribs, as an apple has
        r = math.hypot(v.co.x, v.co.y)
        if r > 0.01:
            a = math.atan2(v.co.y, v.co.x)
            low = max(0, 1 - v.co.z / 0.8)
            k = 1 + 0.035 * math.cos(5 * a) * (0.45 + low)
            v.co.x *= k
            v.co.y *= k
    tube([(0, 0, 1.22), (0.02, 0, 1.46), (0.10, 0, 1.70)], 0.035, INK)
    leaf = curve_outline([(0.0, 0.0, 1), (0.16, 0.17), (0.42, 0.20), (0.66, 0.02, 1), (0.42, -0.10), (0.16, -0.09)])
    plump(leaf, 0.05, INK, 0.05, (0.06, 0, 1.52), voxel=0.014, rot=(math.radians(-24), math.radians(-14), 0))
    return 0


def kids():
    cyl(0.62, 0.14, (0, 0, 0.07), INK, 0.05)
    cyl(0.09, 1.6, (0, 0, 0.9), INK, 0.05)
    z = 0.14
    for i, (R, r) in enumerate([(0.50, 0.185), (0.43, 0.17), (0.36, 0.155), (0.285, 0.14)]):
        bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=96, minor_segments=32, location=(0, 0, z + r * 0.93))
        finish(bpy.context.object, [WHITE, SHADE, WHITE, SHADE][i])
        z += r * 1.86
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.20, segments=48, ring_count=32, location=(0, 0, z + 0.17))
    finish(bpy.context.object, WHITE)
    return 0


def sports():
    turn = math.radians(90)
    cyl(0.10, 1.2, (0, 0, 0.56), INK, 0.02, (0, turn, 0))
    for s in (-1, 1):
        for x, r, h, m in [(0.52, 0.56, 0.22, WHITE), (0.76, 0.46, 0.20, SHADE), (0.94, 0.34, 0.14, WHITE)]:
            cyl(r, h, (s * x, 0, 0.56), m, 0.06, (0, turn, 0))
        cyl(0.13, 0.10, (s * 1.04, 0, 0.56), INK, 0.03, (0, turn, 0))
    return -34


def media():
    lean = D.objects.new("lean", None)
    bpy.context.scene.collection.objects.link(lean)
    parts = [
        box((1.16, 0.05, 1.62), (0, -0.17, 0.81), WHITE, 0.022),
        box((1.16, 0.05, 1.62), (0, 0.17, 0.81), WHITE, 0.022),
        box((0.06, 0.39, 1.62), (-0.575, 0, 0.81), WHITE, 0.026),
        box((1.08, 0.30, 1.54), (0, 0, 0.81), SHADE, 0.004),
        box((0.60, 0.012, 0.055), (0.0, -0.198, 1.18), INK, 0.004),
        box((0.36, 0.012, 0.055), (0.0, -0.198, 1.06), INK, 0.004),
        box((0.085, 0.012, 0.42), (0.36, -0.203, 0.02), INK, 0.004),
    ]
    for p in parts:
        p.parent = lean
    lean.parent = ROOT
    return 28


def hobby():
    def side(ax, ay, bx, by, bump):
        """One edge of the piece from a to b with a round knob to the outside (1) or a hole (-1)."""
        d = Vector((bx - ax, by - ay)); L = d.length; d.normalize(); n = Vector((d.y, -d.x)) * bump
        a = Vector((ax, ay)); m = a + d * L / 2; r = 0.20 * L / 1.2; c = m + n * r * 0.86
        pts = [a + d * L * t for t in (0, 0.12, 0.24, 0.34)]
        s = math.atan2(-n.y, -n.x)
        for i in range(15):
            q = math.radians(38 + (322 - 38) * i / 14)
            v = math.cos(q) * (-n) + math.sin(q) * (-d)
            pts.append(c + v * r)
        pts += [a + d * L * t for t in (0.66, 0.76, 0.88)]
        return [(p.x, p.y) for p in pts]
    a, b, lo, hi = -0.60, 0.60, 0.0, 1.20
    line = side(a, lo, b, lo, -1) + side(b, lo, b, hi, 1) + side(b, hi, a, hi, 1) + side(a, hi, a, lo, -1)
    plump(line, 0.36, WHITE, 0.09, voxel=0.018)
    return 24


def other():
    box((1.5, 1.1, 1.0), (0, 0, 0.5), WHITE, 0.035)
    box((0.26, 1.106, 1.006), (0, 0, 0.5), SHADE, 0.036)
    box((0.42, 0.012, 0.28), (0.44, -0.552, 0.70), INK, 0.004)
    return 26


LIST = dict(fashion=fashion, shoes=shoes, electronics=electronics, home=home, furniture=furniture, kitchen=kitchen, beauty=beauty, groceries=groceries, kids=kids,
            sports=sports, media=media, hobby=hobby, other=other)
for kind in (LIST if KINDS == "all" else KINDS.split(",")):
    ROOT = setup()
    rest = LIST[kind]()
    rest = 18 if rest is None else rest
    scene = bpy.context.scene
    for f in range(FRAMES) if TURN else [FRAMES - 1]:
        path = f"{OUT}/{kind}-{f:02d}.png" if TURN else f"{OUT}/{kind}.png"
        if os.path.exists(path):
            continue
        t = f / (FRAMES - 1)
        # Slows down towards the end, so the page needs no easing of its own.
        ROOT.rotation_euler[2] = math.radians(rest - 118 * (1 - t) ** 2.4)
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
