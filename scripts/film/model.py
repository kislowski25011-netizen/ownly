"""Writes the headphones of the film as a small model for the browser.

Run by scene.py in place of a picture: scene.py model "0" 100x100 1 public/film/2/headphones.bin model.py
One cup is written once and drawn twice. Every point: place (3 x int16, in 1/64000 m), direction (3 x int8),
how much light reaches it (uint8), part (uint8), 1 byte unused. Before that the numbers of points, corners and corners of the cup.
"""

import zlib

import numpy as np
from mathutils.bvhtree import BVHTree

PARTS = ["cap", "ring", "shell", "cushion", "driver", "rim", "fork", "band", "pad"]
RAYS = 96

cup = next(o for o in hp.children if o.type == "EMPTY" and o.location.x > 0)
# What shows when it comes apart: the inner wall, and the driver with its rim.
turned("shell", [(0.052, 0.027), (0.0655, 0.014), (0.0655, -0.01)], "shell", cup)
waves = [(0.0001, -0.004)] + [(r / 1000, -0.006 + 0.0022 * math.sin(r * 0.62)) for r in range(3, 50, 1)]
turned("driver", waves, "mesh", cup)
turned("rim", arc(0.053, -0.006, 0.0042, 190, -100, 12), "brass", cup)
bpy.context.view_layer.update()
graph = bpy.context.evaluated_depsgraph_get()


def read(o, space):
    """Points, directions and triangles of one part."""
    me = bpy.data.meshes.new_from_object(o.evaluated_get(graph))
    m = space.inverted() @ o.matrix_world
    me.transform(m)
    me.calc_loop_triangles()
    at = {}
    points, corners = [], []
    for t in me.loop_triangles:
        for i in t.vertices:
            if i not in at:
                at[i] = len(points)
                v = me.vertices[i]
                points.append((v.co.copy(), v.normal.copy()))
            corners.append(at[i])
    return points, corners


def light(points, tree):
    """The share of the sky above each point that nothing blocks."""
    rng = np.random.default_rng(3)
    out = []
    for co, no in points:
        free = 0
        for d in rng.normal(size=(RAYS, 3)):
            v = Vector(d).normalized() + no
            v = v.normalized() if v.length > 1e-4 else no
            free += tree.ray_cast(co + no * 0.0006, v, 0.09)[0] is None
        out.append(free / RAYS)
    return out


def gather(objects, space):
    points, corners, parts = [], [], []
    for o in objects:
        name = "ring" if o.name.startswith("ring") else o.name.split(".")[0]
        p, c = read(o, space)
        corners += [i + len(points) for i in c]
        points += p
        parts += [PARTS.index("fork" if name == "pin" else name)] * len(p)
    tree = BVHTree.FromPolygons([p for p, _ in points], [corners[i : i + 3] for i in range(0, len(corners), 3)])
    return points, corners, parts, light(points, tree)


a = gather([o for o in cup.children], cup.matrix_world)
b = gather([o for o in hp.children if o.type != "EMPTY"], hp.matrix_world)
points = a[0] + b[0]
corners = a[1] + [i + len(a[0]) for i in b[1]]
rows = np.zeros(len(points), dtype=[("at", "<i2", 3), ("to", "i1", 3), ("light", "u1"), ("part", "u1"), ("none", "u1")])
rows["at"] = [[round(v * 64000) for v in p] for p, _ in points]
rows["to"] = [[round(v * 127) for v in n] for _, n in points]
rows["light"] = [round(v * 255) for v in a[3] + b[3]]
rows["part"] = a[2] + b[2]
assert len(points) < 65536
head = np.array([len(points), len(corners), len(a[1])], dtype="<u4")
data = zlib.compress(head.tobytes() + rows.tobytes() + np.array(corners, dtype="<u2").tobytes(), 9)
open(out, "wb").write(data)
print("MODEL", len(points), len(corners) // 3, len(data), flush=True)
os._exit(0)
