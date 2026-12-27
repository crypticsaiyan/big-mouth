"""Packs the painted spectators into one sheet: python3 art/crowd.py <look> <folder>
Reads crowd_a (still), crowd_b (shouting) and crowd_c (holding something up), six people in each. Without a third picture
the first one is used again. Writes public/looks/<look>/crowd.webp."""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

W, H = 170, 320
sheet = Image.new("RGBA", (W * 6, H * 3))
for row, name in enumerate(("crowd_a", "crowd_b", "crowd_c")):
    path = f"{sys.argv[2]}/{name}.png"; data = np.asarray(Image.open(path if os.path.exists(path) else f"{sys.argv[2]}/crowd_a.png").convert("RGBA")).copy()
    if data[..., 3].min() > 200:  # painted on flat gray
        ground = np.abs(data[..., :3].astype(int) - np.median(data[:8].reshape(-1, 4), 0)[:3]).max(-1) < 20
        lab, n = nd.label(ground); size = nd.sum(ground, lab, range(1, n + 1)); data[np.isin(lab, 1 + np.flatnonzero(size > 260)), 3] = 0
        data[~nd.binary_erosion(data[..., 3] > 0, iterations=1), 3] = 0
    lab, n = nd.label(data[..., 3] > 100)
    size = nd.sum(np.ones_like(lab), lab, range(1, n + 1)); big = np.argsort(size)[::-1][:6] + 1
    people = []
    for one in big:
        ys, xs = np.where(lab == one); b = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1); cut = data[b[1]:b[3], b[0]:b[2]].copy()
        cut[lab[b[1]:b[3], b[0]:b[2]] != one] = 0; people.append((b, Image.fromarray(cut)))
    people.sort(key=lambda p: p[0][0]); boxes = [b for b, _ in people]
    # One scale for the row, so everybody keeps their height.
    k = min((W - 6) / max(b[2] - b[0] for b in boxes), (H - 4) / max(b[3] - b[1] for b in boxes))
    for i, (_, one) in enumerate(people):
        one = one.resize((max(1, int(one.width * k)), max(1, int(one.height * k))), Image.LANCZOS)
        sheet.paste(one, (i * W + (W - one.width) // 2, (row + 1) * H - one.height))
sheet.save(f"public/looks/{sys.argv[1]}/crowd.webp", quality=82, method=6)
print("crowd", sheet.size)
