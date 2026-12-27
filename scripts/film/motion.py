"""Where every point of a picture has moved to in the next and in the previous picture.

Run by scene.py in place of a picture, see docs/design/film.md. The page needs it to draw the places between two pictures.
For each pair of pictures the file holds two grids: the way from the first to the second, then the way back.
A grid holds the ways to the right, then the ways down, in 1/8192 of the picture as 16 bit numbers,
then how near each point is (0 far to 255) and how much the net tears there (0 not at all to 255).
Each number is stored as the difference to its left neighbour (the first in a row to the one above),
all low bytes of a grid before all high bytes, and the whole file is compressed with zlib.
"""

import zlib

import numpy as np
from mathutils import Matrix
from mathutils.bvhtree import BVHTree

COLUMNS, ROWS = (128, 72) if W >= H else (54, 96)
FN = float(os.environ["FN"])


def camera():
    deps = bpy.context.evaluated_depsgraph_get()
    view = np.array(co.matrix_world.inverted())
    return np.array(co.calc_matrix_camera(deps, x=W, y=H)) @ view


def project(matrix, points):
    q = np.c_[points, np.ones(len(points))] @ matrix.T
    depth = np.maximum(q[:, 3], 0.02)
    return np.c_[q[:, 0] / depth * 0.5 + 0.5, 0.5 - q[:, 1] / depth * 0.5]


def tree(objects, into=None):
    """One search tree for many objects, in the space of `into` or of the scene."""
    deps = bpy.context.evaluated_depsgraph_get()
    points, faces = [], []
    for o in objects:
        shape = o.evaluated_get(deps)
        mesh = shape.to_mesh()
        matrix = (into.matrix_world.inverted() if into else Matrix()) @ o.matrix_world
        first = len(points)
        points += [matrix @ v.co for v in mesh.vertices]
        faces += [[first + i for i in f.vertices] for f in mesh.polygons]
        shape.to_mesh_clear()
    return BVHTree.FromPolygons(points, faces)


pose(0)
bpy.context.view_layer.update()
hinges = [h for h, _, _ in fl]
moving = {o for h in hinges for o in h.children_recursive}
drawn = [o for o in sc.objects if o.type in ("MESH", "CURVE")]
still_tree = tree([o for o in drawn if o not in moving])
trees = [(None, still_tree)] + [(h, tree(h.children_recursive, h)) for h in hinges]


def look(u):
    """What each point of the grid shows: how far away it is, the flap it belongs to, if any, and the place on it."""
    pose(u)
    bpy.context.view_layer.update()
    corners = cam.view_frame(scene=sc)
    top_left = co.matrix_world @ next(v for v in corners if v.x < 0 and v.y > 0)
    top_right = co.matrix_world @ next(v for v in corners if v.x > 0 and v.y > 0)
    low_left = co.matrix_world @ next(v for v in corners if v.x < 0 and v.y < 0)
    origin = co.matrix_world.translation
    spaces = [(h, t, h.matrix_world.inverted() if h else Matrix()) for h, t in trees]
    hits = []
    for j in range(ROWS + 1):
        for i in range(COLUMNS + 1):
            # The outermost points look a hair inwards, so they still hit what the picture shows.
            x, y = min(max(i / COLUMNS, 0.001), 0.999), min(max(j / ROWS, 0.001), 0.999)
            to = (top_left + (top_right - top_left) * x + (low_left - top_left) * y - origin).normalized()
            best = (50, None, origin + to * 50)
            for h, t, space in spaces:
                place, _, _, far = t.ray_cast(space @ origin, space.to_3x3() @ to)
                if place and far < best[0]:
                    best = (far, h, place)
            hits.append(best)
    return hits


def ways(hits, u0, u1):
    seen = []
    for u in (u0, u1):
        pose(u)
        bpy.context.view_layer.update()
        seen.append(project(camera(), np.array([(h.matrix_world @ p if h else p)[:] for _, h, p in hits])))
    way = (seen[1] - seen[0]).reshape(ROWS + 1, COLUMNS + 1, 2)
    # The net is coarser than the edges in the picture. Next to an edge, everything moves with what is in front,
    # otherwise the edge would fray. The ground behind it is plain enough to be pulled along.
    far = np.array([h[0] for h in hits]).reshape(ROWS + 1, COLUMNS + 1)
    wide, deep = np.pad(way, ((1, 1), (1, 1), (0, 0)), "edge"), np.pad(far, 1, "edge")
    front, best = way.copy(), far * 0.97
    pulled = np.zeros(far.shape, bool)
    for b in (-1, 0, 1):
        for c in (-1, 0, 1):
            part = np.s_[1 + b : 1 + b + ROWS + 1, 1 + c : 1 + c + COLUMNS + 1]
            nearer = deep[part] < best
            front[nearer] = wide[part][nearer]
            best = np.where(nearer, deep[part], best)
            pulled |= nearer
    # Where front and ground go very different ways, the page lets the other picture through.
    apart = np.hypot(*((front - way) * (W, H)).transpose(2, 0, 1)) / max(W, H)
    near = np.where(pulled, best, far)
    return front, np.clip(255 * 0.5 / near, 0, 255), np.clip(apart / 0.012, 0, 1) * 255


def pack(net):
    way, near, torn = net
    planes = np.stack([way[..., 0] * 8192, way[..., 1] * 8192, near, torn])
    grid = np.clip(np.round(planes), -32768, 32767).astype(np.int32)
    step = grid.copy()
    step[:, :, 1:] -= grid[:, :, :-1]
    step[:, 1:, 0] -= grid[:, :-1, 0]
    raw = (step & 0xFFFF).astype("<u2")
    return (raw & 255).astype(np.uint8).tobytes() + (raw >> 8).astype(np.uint8).tobytes()


places = [k / FN for k in frames]
nets = [look(u) for u in places]
data = b""
for i in range(len(places) - 1):
    data += pack(ways(nets[i], places[i], places[i + 1])) + pack(ways(nets[i + 1], places[i + 1], places[i]))
done = zlib.compress(data, 9)
open(out, "wb").write(done)
print("MOTION", COLUMNS, ROWS, len(places), len(data), len(done), flush=True)
frames = []
