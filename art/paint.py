"""Turns painted body parts into 3D: python3 art/paint.py <look>/<body> <folder with the paintings>
Reads art/bodies/<look>/<body>.json. The outline of a painting becomes the silhouette, its colors the surface.
  tube:   every row of the outline becomes an ellipse (limbs, torso, helmet)
  pillow: thickness grows from the edge inward (shield, blade, mask)
  sheet:  one bent layer with folds (cape, cloth)
Writes geometry to node_modules/.cache/scan for art/bake.ts, and two texture sheets to public/looks/<look>: colors, and metal, roughness, glow
with a map of skin in the fourth channel, so the game can change skin tone and dye clothes without mixing them up."""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

body, folder = sys.argv[1], sys.argv[2]
spec = json.load(open(f"art/bodies/{body}.json"))
missing = [n for n, part in spec["parts"].items() if not os.path.exists(f"{folder}/{part.get('image', n)}.png")]
if missing: print("not painted yet:", ", ".join(missing))
for n in missing: del spec["parts"][n]
SHEET = spec.get("sheet", 2048)
CACHE = "node_modules/.cache/scan"
LOOK, NAME = body.split("/"); OUT = f"public/looks/{LOOK}/{NAME}"
os.makedirs(CACHE, exist_ok=True); os.makedirs(f"public/looks/{LOOK}", exist_ok=True)

def load(name, crop):
    im = np.asarray(Image.open(f"{folder}/{name}.png").convert("RGBA")).astype(np.float32) / 255
    rgb, a = im[..., :3], im[..., 3]
    if a.min() > 0.5:  # no transparency: the background is flat green
        green = np.clip((rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])) * 3, 0, 1)
        a = 1 - green
        rgb = rgb.copy(); rgb[..., 1] = np.minimum(rgb[..., 1], np.maximum(rgb[..., 0], rgb[..., 2]) * 1.05)
    solid = a > 0.6
    # Drop specks: keep pieces bigger than 0.4% of the whole.
    lab, n = nd.label(solid)
    if n > 1:
        size = nd.sum(solid, lab, range(1, n + 1)); keep = 1 + np.flatnonzero(size > solid.sum() * 0.004); solid = np.isin(lab, keep)
    solid = nd.binary_erosion(solid, iterations=1)
    ys, xs = np.where(solid); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    rgb, solid = rgb[y0:y1, x0:x1], solid[y0:y1, x0:x1]
    if crop:
        h = solid.shape[0]; a0, a1 = int(crop[0] * h), int(crop[1] * h); rgb, solid = rgb[a0:a1], solid[a0:a1]
    # Bleed the inner colors outward, so edges never show the old background.
    inner = nd.binary_erosion(solid, iterations=2)
    idx = nd.distance_transform_edt(~inner, return_distances=False, return_indices=True)
    return rgb[idx[0], idx[1]], solid

def smooth(v, s): return nd.gaussian_filter1d(v, s, mode="nearest") if s > 0 else v

def rows(solid, n, soft):
    h, w = solid.shape; left, right = np.zeros(n), np.zeros(n)
    closed = nd.binary_closing(np.pad(solid, 20), iterations=12)[20:-20, 20:-20] | solid
    for i in range(n):
        xs = np.flatnonzero(closed[min(h - 1, int((i + 0.5) / n * h))]); left[i], right[i] = (xs[0], xs[-1] + 1) if len(xs) else (np.nan, np.nan)
    for v in (left, right):
        bad = np.isnan(v); v[bad] = np.interp(np.flatnonzero(bad), np.flatnonzero(~bad), v[~bad])
    return smooth(left, soft) - 1.5, smooth(right, soft) + 1.5

def skin_map(rgb, solid, part):
    """1 is skin, 0.5 is something in a face that keeps its color, 0 is cloth and may be dyed."""
    if not part.get("skin"): return np.zeros(solid.shape, np.float32)
    top, low = rgb.max(-1), rgb.min(-1); span = top - low + 1e-4; hue = (rgb[..., 1] - rgb[..., 2]) / span * 60; sat = span / (top + 1e-4)
    if "skin_box" in part:  # drawn faces have violet shadows, so the place decides, not the color alone
        h, w = solid.shape; yy, xx = np.mgrid[:h, :w]; x0, x1, y0, y1 = part["skin_box"]; inside = (xx > x0 * w) & (xx < x1 * w) & (yy > y0 * h) & (yy < y1 * h)
        flesh = solid & inside & (top > 0.55) & (sat > 0.09) & (sat < 0.62) & (rgb[..., 0] > rgb[..., 1] + 0.03)
        return nd.gaussian_filter(np.maximum(nd.binary_closing(nd.binary_opening(flesh), iterations=2), inside * 0.5 * bool(part.get("face"))).astype(np.float32), 0.8)
    a, b, c, d, dark = part["skin"] if isinstance(part["skin"], list) else [8, 31, 0.24, 0.74, 0.5]
    warm = (rgb[..., 0] >= rgb[..., 1]) & (rgb[..., 1] >= rgb[..., 2] * 0.98)
    flesh = solid & warm & (hue > a) & (hue < b) & (sat > c) & (sat < d) & (top > dark)
    flesh = nd.binary_opening(flesh, iterations=1); lab, n = nd.label(flesh)
    if n: size = nd.sum(flesh, lab, range(1, n + 1)); flesh = np.isin(lab, 1 + np.flatnonzero(size > solid.sum() * part.get("speck", 0.004)))
    # Small shaded spots inside a face or a hand are skin too.
    grow = nd.binary_closing(np.pad(flesh, 9), iterations=3)[9:-9, 9:-9] & solid & (hue > -12) & (hue < b + 8) & warm; out = np.maximum(flesh, grow).astype(np.float32)
    if part.get("face"):
        lab, n = nd.label(nd.binary_closing(np.pad(flesh, 60), iterations=24)[60:-60, 60:-60])
        if n:
            size = nd.sum(flesh, lab, range(1, n + 1)); face = nd.binary_fill_holes(lab == 1 + np.argmax(size)); x0, x1, y0, y1 = part["face"] if isinstance(part["face"], list) else [0, 1, 0, 1]
            h, w = solid.shape; yy, xx = np.mgrid[:h, :w]; face &= (xx > x0 * w) & (xx < x1 * w) & (yy > y0 * h) & (yy < y1 * h); out = np.maximum(out, face * 0.5)
    return nd.gaussian_filter(out, 0.8)

def grid_mesh(P, U, wrap=False):
    r, c, _ = P.shape; du = np.gradient(P, axis=1); dv = np.gradient(P, axis=0); N = np.cross(dv, du); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9
    i = np.arange(r * c).reshape(r, c); a, b, d, e = i[:-1, :-1], i[:-1, 1:], i[1:, :-1], i[1:, 1:]
    return P.reshape(-1, 3), N.reshape(-1, 3), U.reshape(-1, 2), np.stack([a, d, b, b, d, e], -1).reshape(-1)

def bumps(part, x, y):
    """Extra depth: [center x, center y, radius x, radius y, amount], in fractions of the painting."""
    z = np.zeros_like(x)
    for cx, cy, rx, ry, k in part.get("bumps", []): z += k * np.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))
    return z

def build(part, solid, back):
    h, w = solid.shape; H = part["height"]; k = H / h; px, py = part.get("pivot", [0.5, 0.5]); mode = part.get("mode", "tube")
    wide = part.get("wide", 1); X = lambda x: (x / w - px) * w * k * wide
    Y = lambda y: (py - y / h) * H
    out = []
    if mode == "tube":
        n, seg = part.get("rows", 56), part.get("segments", 22); L, R = rows(solid, n, part.get("soft", 1.2)); y = np.linspace(0, h, n)
        if "clip" in part: L, R = np.maximum(L, part["clip"][0] * w), np.minimum(R, part["clip"][1] * w)
        # A limb that was painted bent hangs straight in the model.
        c, half = (L + R) / 2, (R - L) / 2; line = c + (w * px - smooth(c, n / 9)) * part.get("straight", 0); depth = part.get("depth", 0.9); even = part.get("even", 0.35)
        d = (depth * (half * (1 - even) + half.max() * even)) * k * wide
        if part.get("round_top"): t = np.clip(y / h / part["round_top"], 0, 1); d = d * np.sqrt(1 - (1 - t) ** 2 + 1e-4)
        if part.get("round_bottom"): t = np.clip((1 - y / h) / part["round_bottom"], 0, 1); d = d * np.sqrt(1 - (1 - t) ** 2 + 1e-4)
        lum = nd.gaussian_filter(part["_lum"], [h / 40, w / 70]); crease = lum - nd.gaussian_filter(lum, [h / 9, w / 8])
        for side in ((-1,) if part.get("behind") else (1, -1)):
            a = np.linspace(-np.pi / 2, np.pi / 2, seg * 2 + 1); s = np.sin(a); flat = part.get("square", 0)
            co = np.cos(a) ** (1 - 0.6 * flat)
            u = 0.45 * s + 0.55 * a / (np.pi / 2)
            xs = line[:, None] + half[:, None] * s[None]; ui = c[:, None] + half[:, None] * u[None]; yy = np.repeat(y[:, None], len(a), 1)
            z = side * d[:, None] * co[None] * (1 if side > 0 else part.get("back_depth", 0.9))
            if part.get("folds"):
                f = 1 + part["folds"] * nd.map_coordinates(crease, [np.clip(yy, 0, h - 1), np.clip(w - ui if part.get("behind") else ui, 0, w - 1)], order=1) * np.minimum(1, yy / h * 4)
                xs, z = line[:, None] + (xs - line[:, None]) * f, z * f
            if side > 0: z = z + bumps(part, ui / w, yy / h) * co[None] ** 0.5
            P = np.stack([X(xs), Y(yy), z], -1); U = np.stack([ui / w, yy / h], -1)
            if side < 0: P, U = P[:, ::-1], U[:, ::-1]
            out.append((*grid_mesh(P, U), side))
    elif mode == "pillow":
        step = max(h, w) / part.get("grid", 72); gx, gy = np.meshgrid(np.linspace(0, w, int(w / step) + 2), np.linspace(0, h, int(h / step) + 2))
        lab, n = nd.label(nd.binary_fill_holes(solid) & ~solid); fill = solid.copy()  # tiny holes are paint, big ones are real
        for i in range(1, n + 1):
            if (lab == i).sum() < solid.sum() * 0.002: fill |= lab == i
        dt = nd.distance_transform_edt(np.pad(fill, 2))[2:-2, 2:-2]; core = dt > 1.5; dt = nd.gaussian_filter(dt, step * 0.35)
        at = lambda v, order: nd.map_coordinates(v, [np.clip(gy, 0, h - 1), np.clip(gx, 0, w - 1)], order=order)
        q = at(dt, 1); inside = at(core.astype(np.float32), 0) > 0.5; near = nd.maximum_filter(inside, 3); rim = near & ~inside
        t = np.where(inside, np.clip(q / (part.get("round", 1) * dt.max()), 0, 1), 0)
        # The rim snaps to the outline, so front and back meet exactly there.
        snap = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
        gx, gy = np.where(rim, at(snap[1].astype(np.float32), 0), gx), np.where(rim, at(snap[0].astype(np.float32), 0), gy)
        z0 = part["depth"] * np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1)); bend = part.get("bend", 0) * ((gx / w - 0.5) * 2) ** 2
        lean = part.get("lean", 0) * (gy / h - py)
        for side in (1, -1):
            z = side * z0 * (1 if side > 0 else part.get("back_depth", 1)) - bend + lean
            if side > 0: z = z + bumps(part, gx / w, gy / h) * np.clip(t * 3, 0, 1)
            P = np.stack([X(gx), Y(gy), z], -1); U = np.stack([gx / w, gy / h], -1); p, m, u, i = grid_mesh(P, U)
            good = near.reshape(-1); i = i.reshape(-1, 3); i = i[good[i].all(1)]
            if side < 0: m, i = -m, i[:, ::-1]
            out.append((p, m, u, i.reshape(-1), side))
    else:  # sheet
        nx, ny = part.get("grid", [44, 52]); gx, gy = np.meshgrid(np.linspace(0, w, nx), np.linspace(0, h, ny)); fx, fy = gx / w - 0.5, gy / h
        lum = nd.gaussian_filter(part["_lum"], [h / 26, w / 60]); fold = nd.map_coordinates(lum - nd.gaussian_filter(part["_lum"], [h / 8, w / 7]), [np.clip(gy, 0, h - 1), np.clip(gx, 0, w - 1)], order=1)
        z = part.get("folds", 0.9) * fold * (0.3 + fy) + part.get("bend", 0.5) * (0.25 - fx ** 2) * 4 * (1 - 0.35 * fy) + part.get("flare", 0) * fy ** 1.4
        z *= part.get("facing", 1); inside = nd.map_coordinates(nd.binary_dilation(solid, iterations=int(w / nx) + 2).astype(np.float32), [np.clip(gy, 0, h - 1), np.clip(gx, 0, w - 1)], order=0) > 0.5
        flip = -1 if part.get("facing", 1) < 0 else 1
        P = np.stack([X(gx) * flip, Y(gy), z], -1); U = np.stack([gx / w, gy / h], -1); p, m, u, i = grid_mesh(P, U); i = i.reshape(-1, 3); i = i[inside.reshape(-1)[i].all(1)]
        out.append((p, m, u, i.reshape(-1), 1))
    return out

parts, pictures = {n: {**spec.get("defaults", {}), "image": n, **p} for n, p in spec["parts"].items()}, []
for name, part in parts.items():
    front = load(part["image"], part.get("crop")); 
    if "size" in part: part["height"] = part["size"] * front[0].shape[0] / max(front[0].shape[:2])
    part["_lum"] = front[0] @ np.array([0.3, 0.59, 0.11], np.float32)
    if part.get("copy"): continue
    pictures.append([name, "front", *front, part.get("detail", 1) * part["height"] / front[0].shape[0]])
    if "back" in part:
        rear = load(part["back"], part.get("crop")); pictures.append([name, "back", *rear, part.get("detail", 1) * part["height"] / rear[0].shape[0] * 0.75])

# Fit every picture on one square sheet: find the largest common scale that still fits, row by row.
def pack(scale):
    boxes = sorted([(max(8, int(rgb.shape[0] * k * scale)), max(8, int(rgb.shape[1] * k * scale)), i) for i, (_, _, rgb, _, k) in enumerate(pictures)], reverse=True)
    x = y = shelf = 0; at = {}
    for h, w, i in boxes:
        if w + 12 > SHEET: return None
        if x + w + 12 > SHEET: x, y, shelf = 0, y + shelf, 0
        shelf = max(shelf, h + 12)
        if y + shelf > SHEET: return None
        at[i] = (x + 6, y + 6, w, h); x += w + 12
    return at
lo, hi = 20.0, 4000.0
for _ in range(40):
    mid = (lo + hi) / 2
    if pack(mid): lo = mid
    else: hi = mid
layout = pack(lo)

color = np.zeros((SHEET, SHEET, 4), np.float32); mask = np.zeros((SHEET, SHEET, 4), np.float32); place = {}
mask[..., 1] = 0.8; mask[..., 3] = 1
for i, (name, side, rgb, solid, _) in enumerate(pictures):
    x, y, w, h = layout[i]; size = (w, h); part = parts[name]
    c = np.asarray(Image.fromarray((rgb * 255).astype(np.uint8)).resize(size, Image.LANCZOS)).astype(np.float32) / 255
    a = np.asarray(Image.fromarray((solid * 255).astype(np.uint8)).resize(size, Image.LANCZOS)).astype(np.float32) / 255
    flesh = np.asarray(Image.fromarray((skin_map(rgb, solid, part) * 255).astype(np.uint8)).resize(size, Image.BILINEAR)).astype(np.float32) / 255
    m = 6; flesh = np.pad(flesh, m, mode="edge"); c = np.pad(c, ((m, m), (m, m), (0, 0)), mode="edge"); a = np.pad(a, m); ys, xs = slice(y - m, y + h + m), slice(x - m, x + w + m)
    top, low = c.max(-1), c.min(-1); sat = (top - low) / (top + 1e-4); lum = c @ np.array([0.3, 0.59, 0.11], np.float32)
    ember = np.clip((c[..., 0] - 0.72) * 5, 0, 1) * np.clip((sat - 0.72) * 6, 0, 1) * (c[..., 0] > c[..., 2] * 2.6); ember = nd.gaussian_filter(ember, 0.7) * part.get("glow", 1) * np.clip((lum - part.get("glow_from", 0)) * 8, 0, 1)
    red = np.clip((c[..., 0] - c[..., 1] * 1.42) * 7, 0, 1)  # rust and red cloth do not reflect like metal
    gold = np.clip((sat - 0.42) * 4, 0, 1) * np.clip((lum - 0.3) * 5, 0, 1) * (c[..., 1] > c[..., 2] * 1.35)
    metal = part.get("metal", 0) * np.clip(0.75 + gold * 0.4 - red * 0.8, 0, 1) if part.get("metal", 0) else np.zeros_like(lum)
    fine = lum - nd.gaussian_filter(lum, 9); rough = np.clip(part.get("rough", 0.62) - fine * 0.9 - gold * 0.18 + red * 0.2, 0.18, 1)
    color[ys, xs, :3] = c; color[ys, xs, 3] = np.maximum(a, 0); mask[ys, xs] = np.stack([metal, rough, ember, 1 - flesh * 0.8], -1)
    place[(name, side)] = (x / SHEET, y / SHEET, w / SHEET, h / SHEET)
Image.fromarray((np.clip(color, 0, 1) * 255).astype(np.uint8), "RGBA").save(f"{OUT}.webp", quality=84, method=6, exact=True)
Image.fromarray((mask * 255).astype(np.uint8)).resize((SHEET // 2, SHEET // 2), Image.LANCZOS).save(f"{OUT}_m.webp", quality=84, method=6, exact=True)

for name, part in parts.items():
    source = part.get("copy", name); _, solid = load(part["image"], part.get("crop")); P, N, U, I, base = [], [], [], [], 0
    for p, m, u, i, side in build(part, solid, "back" in part):
        if side < 0 and (source, "back") in place: x, y, w, h = place[(source, "back")]; u = np.stack([1 - u[:, 0], u[:, 1]], -1)
        else:
            x, y, w, h = place[(source, "front")]
            if part.get("behind"): u = np.stack([1 - u[:, 0], u[:, 1]], -1)
        if part.get("mirror"): p = p * [-1, 1, 1]; m = m * [-1, 1, 1]; i = i.reshape(-1, 3)[:, ::-1].reshape(-1)
        P.append(p); N.append(m); U.append(np.stack([x + u[:, 0] * w, 1 - (y + u[:, 1] * h)], -1)); I.append(i + base); base += len(p)
    p, m, u, i = (np.concatenate(v) for v in (P, N, U, I))
    with open(f"{CACHE}/{LOOK}_{NAME}_{name}.bin", "wb") as f:
        f.write(np.uint32([len(p), len(i)]).tobytes()); [f.write(v.astype(np.float32).tobytes()) for v in (p, m, u)]; f.write(i.astype(np.uint32).tobytes())
print(body, f"{lo:.0f} pixels per unit,", {f: os.path.getsize(f"{OUT}{f}.webp") // 1024 for f in ("", "_m")}, "KB")
