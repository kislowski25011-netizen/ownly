"""What the page needs to know about the scene to draw the places between two pictures.

Run by scene.py in place of a picture, see docs/design/film.md. The file is compressed with zlib and holds, little-endian:
1. Three uint32: number of points and of corners of the parcel, number of pictures.
2. The parcel as nine plain boards: per point the place and the part it turns with (4 x float32), then the corners (uint16).
   Part 0 stands still, parts 1 to 4 are the flaps.
3. For each picture and part the matrix from the part to the picture (16 x float32, column by column).
4. For each pair of pictures a grid over the first one, without the parcel: the way to the second picture to the right
   and down in 1/8192 of the picture, then how near the point is in the first and in the second picture (8192 / metres).
   Each number is stored as the difference to its left neighbour (the first in a row to the one above), 16 bit,
   all low bytes of a grid before all high bytes.
"""

import zlib

import numpy as np
from mathutils.bvhtree import BVHTree

COLUMNS, ROWS = (128, 72) if W >= H else (54, 96)
FN = float(os.environ["FN"])


def camera():
    deps = bpy.context.evaluated_depsgraph_get()
    view = np.array(co.matrix_world.inverted())
    return np.array(co.calc_matrix_camera(deps, x=W, y=H)) @ view


def tree(objects):
    """One search tree for many objects."""
    deps = bpy.context.evaluated_depsgraph_get()
    points, faces = [], []
    for o in objects:
        mesh = o.evaluated_get(deps).to_mesh()
        first = len(points)
        points += [o.matrix_world @ v.co for v in mesh.vertices]
        faces += [[first + i for i in f.vertices] for f in mesh.polygons]
        o.evaluated_get(deps).to_mesh_clear()
    return BVHTree.FromPolygons(points, faces)


def board(middle, size, part):
    """A box of small squares, so that a picture laid on it stays straight."""
    points, corners = [], []
    for axis in range(3):
        a, b = (axis + 1) % 3, (axis + 2) % 3
        across, along = (max(1, math.ceil(size[k] / 0.05)) for k in (a, b))
        for side in (-0.5, 0.5):
            first = len(points)
            for i in range(across + 1):
                for j in range(along + 1):
                    p = [0, 0, 0]
                    p[axis], p[a], p[b] = side * size[axis], (i / across - 0.5) * size[a], (j / along - 0.5) * size[b]
                    points.append([m + q for m, q in zip(middle, p)] + [part])
            for i in range(across):
                for j in range(along):
                    k = first + i * (along + 1) + j
                    corners += [k, k + 1, k + along + 1, k + along + 1, k + 1, k + along + 2]
    return points, corners


pose(0)
bpy.context.view_layer.update()
turning = [root] + [h for h, _, _ in fl]
boards = [(o, 0) for o in root.children if o.name.split(".")[0] == "b"]
boards += [(o, i + 1) for i, h in enumerate(turning[1:]) for o in h.children if o.name.split(".")[0] == "f"]
points, corners = [], []
for o, part in boards:
    p, c = board(o.location, [max(v.co[k] for v in o.data.vertices) * 2 for k in range(3)], part)
    corners += [i + len(points) for i in c]
    points += p
parcel = {o for h in turning[1:] for o in h.children} | {o for o, _ in boards} | {lb}
parcel |= {o for o in root.children if o.name.split(".")[0] == "te"}
rest = tree([o for o in sc.objects if o.type in ("MESH", "CURVE") and o not in parcel])


def look(u):
    """What each point of the grid shows once the parcel is gone, and how the parts of the parcel lie in the picture."""
    pose(u)
    bpy.context.view_layer.update()
    corners = cam.view_frame(scene=sc)
    top_left = co.matrix_world @ next(v for v in corners if v.x < 0 and v.y > 0)
    top_right = co.matrix_world @ next(v for v in corners if v.x > 0 and v.y > 0)
    low_left = co.matrix_world @ next(v for v in corners if v.x < 0 and v.y < 0)
    origin = co.matrix_world.translation
    hits = []
    for j in range(ROWS + 1):
        for i in range(COLUMNS + 1):
            # The outermost points look a hair inwards, so they still hit what the picture shows.
            x, y = min(max(i / COLUMNS, 0.001), 0.999), min(max(j / ROWS, 0.001), 0.999)
            to = (top_left + (top_right - top_left) * x + (low_left - top_left) * y - origin).normalized()
            hits.append((rest.ray_cast(origin, to)[0] or origin + to * 50)[:])
    return np.array(hits), camera(), [camera() @ np.array(o.matrix_world) for o in turning]


def way(one, two):
    hits = np.c_[one[0], np.ones(len(one[0]))]
    a, b = hits @ one[1].T, hits @ two[1].T
    shape = (ROWS + 1, COLUMNS + 1)
    move = np.stack([b[:, k] / np.maximum(b[:, 3], 0.05) - a[:, k] / a[:, 3] for k in (0, 1)]) * [[0.5], [-0.5]]
    far = [np.maximum(q[:, 3], 0.25).reshape(shape) for q in (a, b)]
    planes = [*move.reshape(2, *shape) * 8192, 8192 / far[0], 8192 / far[1]]
    # The grid is coarser than the edges in the picture. Next to an edge, everything moves with what is in front,
    # otherwise the edge would fray. The ground behind it is plain enough to be pulled along.
    best, deep = far[0] * 0.97, np.pad(far[0], 1, "edge")
    wide, planes = [np.pad(p, 1, "edge") for p in planes], [p.copy() for p in planes]
    for b_ in (-1, 0, 1):
        for c in (-1, 0, 1):
            part = np.s_[1 + b_ : 2 + b_ + ROWS, 1 + c : 2 + c + COLUMNS]
            nearer = deep[part] < best
            for p, w in zip(planes, wide):
                p[nearer] = w[part][nearer]
            best = np.where(nearer, deep[part], best)
    return planes


def pack(planes):
    grid = np.clip(np.round(np.stack(planes)), -32768, 32767).astype(np.int32)
    step = grid.copy()
    step[:, :, 1:] -= grid[:, :, :-1]
    step[:, 1:, 0] -= grid[:, :-1, 0]
    raw = (step & 0xFFFF).astype("<u2")
    return (raw & 255).astype(np.uint8).tobytes() + (raw >> 8).astype(np.uint8).tobytes()


seen = [look(k / FN) for k in frames]
data = np.array([len(points), len(corners), len(seen)], "<u4").tobytes()
data += np.array(points, "<f4").tobytes() + np.array(corners, "<u2").tobytes()
data += b"".join(m.T.astype("<f4").tobytes() for _, _, parts in seen for m in parts)
data += b"".join(pack(way(one, two)) for one, two in zip(seen, seen[1:]))
done = zlib.compress(data, 9)
open(out, "wb").write(done)
print("MOTION", COLUMNS, ROWS, len(seen), len(points), len(corners) // 3, len(done), flush=True)
frames = []
