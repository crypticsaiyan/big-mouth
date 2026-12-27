"""Cuts one painting with several objects into single pictures: python3 art/split.py <picture> <output folder> name,name,... [tolerance]
Names go left to right, top row first. The ground may be transparent or one flat color."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

picture, folder, names = sys.argv[1], sys.argv[2], sys.argv[3].split(",")
rgba = np.asarray(Image.open(picture).convert("RGBA")).astype(np.float32)
rgb, alpha = rgba[..., :3], rgba[..., 3]
if alpha.min() > 200:
    edge = np.concatenate([rgb[:8].reshape(-1, 3), rgb[-8:].reshape(-1, 3), rgb[:, :8].reshape(-1, 3), rgb[:, -8:].reshape(-1, 3)])
    ground = np.abs(rgb - np.median(edge, 0)).max(-1) < (int(sys.argv[4]) if len(sys.argv) > 4 else 22)
    # Gray inside an object is paint: only what is joined to the border, or a big clean hole, is ground.
    lab, n = nd.label(ground)
    size = nd.sum(ground, lab, range(1, n + 1))
    outside = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    noise = [nd.standard_deviation(rgb[..., 0], lab, i) for i in range(1, n + 1)] if n < 400 else [9] * n
    solid = ~np.isin(lab, [i for i in range(1, n + 1) if i in outside or (size[i - 1] > 2500 and noise[i - 1] < 3)])
    solid = nd.binary_erosion(solid, iterations=1)
else:
    solid = alpha > 100
lab, n = nd.label(nd.binary_dilation(solid, iterations=5))
size = nd.sum(solid, lab, range(1, n + 1))
if n < len(names):
    sys.exit(f"{picture}: found only {n} of {len(names)} objects")
big = np.argsort(size)[::-1][: len(names)] + 1
boxes = {i: nd.find_objects((lab == i).astype(int))[0] for i in big}
# Loose bits, such as drops and sparks, belong to the nearest object.
mid = {i: ((b[0].start + b[0].stop) / 2, (b[1].start + b[1].stop) / 2) for i, b in boxes.items()}
owner = np.zeros(n + 1, int)
for i in range(1, n + 1):
    if i in boxes: owner[i] = i
    elif size[i - 1] > 40:
        y, x = nd.center_of_mass(lab == i)
        near = min(boxes, key=lambda k: max(boxes[k][0].start - y, y - boxes[k][0].stop, 0) + max(boxes[k][1].start - x, x - boxes[k][1].stop, 0))
        owner[i] = near
rows, left = [], sorted(big, key=lambda i: mid[i][0])
for i in left:
    row = next((r for r in rows if abs(np.mean([mid[k][0] for k in r]) - mid[i][0]) < rgba.shape[0] * 0.2), None)
    row.append(i) if row else rows.append([i])
order = [i for r in rows for i in sorted(r, key=lambda k: mid[k][1])]
whose = owner[lab] * solid
for name, i in zip(names, order):
    ys, xs = np.where(whose == i); cut = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
    out = np.dstack([rgb[cut], (whose[cut] == i) * 255]).astype(np.uint8)
    Image.fromarray(np.pad(out, ((8, 8), (8, 8), (0, 0))), "RGBA").save(f"{folder}/{name}.png")
print(picture.split("/")[-1], "->", ", ".join(names))
